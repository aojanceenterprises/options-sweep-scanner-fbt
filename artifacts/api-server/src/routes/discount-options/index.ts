/**
 * Unusual Options Flow — API routes
 *
 * GET /discount-options/flow         — filtered/sorted unusual flow results
 * GET /discount-options/flow/summary — summary stats from latest cached scan
 * GET /discount-options/signals      — high-conviction directional signals
 */

import { Router, type IRouter } from "express";
import { z } from "zod";
import {
  getFlowScan,
  getCacheAge,
  type FlowEntry,
} from "../../lib/options-flow-scanner";

const router: IRouter = Router();

// ─── Query param schemas ───────────────────────────────────────────────────

const FlowQuerySchema = z.object({
  minSpike:      z.coerce.number().min(0).default(1.5),
  minPremium:    z.coerce.number().min(0).default(10_000),
  minOI:         z.coerce.number().int().min(0).default(0),
  contractType:  z.enum(["all", "call", "put"]).default("all"),
  sortBy:        z.enum(["spike", "premium", "dte", "volume"]).default("spike"),
  maxDte:        z.coerce.number().int().min(0).max(365).default(90),
  // maxItmPct: how deeply ITM (as % of underlying) we allow.
  // Deep ITM options inflate premium with intrinsic value — not price-discovery signal.
  // Default 35 keeps anything within 35% of the money. Set to 100 to disable.
  maxItmPct:     z.coerce.number().min(0).max(100).default(35),
  limit:         z.coerce.number().int().min(1).max(1000).default(200),
  refresh:       z
    .preprocess(
      (v) => (v === "true" || v === "1" ? true : v === "false" || v === "0" ? false : v),
      z.boolean()
    )
    .default(false),
});

// ─── Helpers ──────────────────────────────────────────────────────────────

function sortFlows(flows: FlowEntry[], sortBy: string): FlowEntry[] {
  return [...flows].sort((a, b) => {
    switch (sortBy) {
      case "premium": return b.approxPremium - a.approxPremium;
      case "dte":     return a.dte - b.dte;              // soonest expiry first
      case "volume":  return b.dayVolume - a.dayVolume;
      case "spike":
      default:        return b.spikeRatio - a.spikeRatio;
    }
  });
}

// ─── GET /discount-options/flow ────────────────────────────────────────────

router.get("/discount-options/flow", async (req, res): Promise<void> => {
  const parsed = FlowQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query params", details: parsed.error.flatten() });
    return;
  }

  const { minSpike, minPremium, minOI, maxItmPct, contractType, sortBy, maxDte, limit, refresh } = parsed.data;

  try {
    const scan = await getFlowScan({ forceRefresh: refresh, maxDteDays: maxDte });

    // Apply filters
    let flows = scan.flows.filter((f) => {
      if (f.spikeRatio < minSpike) return false;
      if (f.approxPremium < minPremium) return false;
      if (f.openInterest < minOI) return false;
      if (contractType !== "all" && f.contractType !== contractType) return false;
      if (f.dte > maxDte) return false;
      // Exclude deeply ITM contracts — their high option price is mostly intrinsic
      // value and inflates premium totals without adding directional signal quality.
      // otmPct < 0 = ITM; -35 means 35% ITM.
      if (f.otmPct !== null && f.otmPct < -maxItmPct) return false;
      return true;
    });

    // Sort and limit
    flows = sortFlows(flows, sortBy).slice(0, limit);

    // Recompute summary for the FILTERED view
    const callCount = flows.filter((f) => f.contractType === "call").length;
    const putCount  = flows.filter((f) => f.contractType === "put").length;
    const totalPremium = flows.reduce((s, f) => s + f.approxPremium, 0);
    const avgSpikeRatio =
      flows.length > 0
        ? parseFloat(
            (flows.reduce((s, f) => s + f.spikeRatio, 0) / flows.length).toFixed(2)
          )
        : 0;

    const cacheAgeMs = getCacheAge();
    res.set("X-Cache-Age-Ms", String(cacheAgeMs ?? 0));

    res.json({
      flows,
      summary: {
        ...scan.summary,
        // Override with filtered-view counts for the display header
        totalFlows: flows.length,
        callCount,
        putCount,
        callPutRatio: putCount > 0 ? parseFloat((callCount / putCount).toFixed(2)) : null,
        avgSpikeRatio,
        totalPremium,
      },
      scannedAt: scan.scannedAt,
    });
  } catch (err) {
    req.log?.error({ err }, "options flow scan failed");
    res.status(500).json({ error: "Scan failed. Check Polygon API key and connectivity." });
  }
});

// ─── Signals ──────────────────────────────────────────────────────────────
//
// A "signal" is emitted when:
//   1. A ticker+expiry has ≥ 2 distinct contracts (sweeps) in the SAME direction
//   2. Expiration is within 30 calendar days
//   3. The dominant direction's total premium is ≥ 2× the opposing direction's premium
//
// Quality filters applied before grouping:
//   - dte > 0 (skip expiry-day settlement noise)
//   - openInterest ≥ 10 (skip thin/noise contracts)
//   - otmPct ≥ -35 (skip deep-ITM contracts whose premium is mostly intrinsic)

interface FlowSignal {
  symbol: string;
  expiry: string;
  dte: number;
  direction: "call" | "put";
  sweepCount: number;
  dominantPremium: number;
  opposingPremium: number;
  premiumRatio: number;         // dominantPremium / opposingPremium, capped at 99
  underlyingPrice: number;
  contracts: FlowEntry[];       // dominant-direction contracts, sorted by premium desc
  avgIv: number | null;
}

function computeSignals(allFlows: FlowEntry[]): FlowSignal[] {
  // Step 1 — quality filter
  const candidates = allFlows.filter(
    (f) =>
      f.dte > 0 &&
      f.dte <= 30 &&
      f.openInterest >= 10 &&
      (f.otmPct === null || f.otmPct >= -35)
  );

  // Step 2 — group by (symbol, expiry, contractType)
  const groups = new Map<string, FlowEntry[]>();
  for (const f of candidates) {
    const key = `${f.symbol}|${f.expiry}|${f.contractType}`;
    const g = groups.get(key) ?? [];
    g.push(f);
    groups.set(key, g);
  }

  // Step 3 — aggregate by (symbol, expiry), keeping only groups with ≥ 2 sweeps
  interface ExpiryAgg {
    calls: FlowEntry[];
    puts: FlowEntry[];
    callPremium: number;
    putPremium: number;
    underlyingPrice: number;
    dte: number;
  }
  const byExpiry = new Map<string, ExpiryAgg>();

  for (const [key, entries] of groups) {
    if (entries.length < 2) continue;   // must be multiple sweeps
    const parts = key.split("|");
    const symbol = parts[0];
    const expiry  = parts[1];
    const contractType = parts[2] as "call" | "put";
    const expiryKey = `${symbol}|${expiry}`;

    const existing = byExpiry.get(expiryKey) ?? {
      calls: [], puts: [], callPremium: 0, putPremium: 0,
      underlyingPrice: entries[0]?.underlyingPrice ?? 0,
      dte: entries[0]?.dte ?? 0,
    };
    const premium = entries.reduce((s, f) => s + f.approxPremium, 0);
    if (contractType === "call") {
      existing.calls.push(...entries);
      existing.callPremium += premium;
    } else {
      existing.puts.push(...entries);
      existing.putPremium += premium;
    }
    byExpiry.set(expiryKey, existing);
  }

  // Step 4 — emit signals where dominant side is ≥ 2:1 premium
  const signals: FlowSignal[] = [];

  for (const [expiryKey, data] of byExpiry) {
    const parts   = expiryKey.split("|");
    const symbol  = parts[0];
    const expiry  = parts[1];
    const { calls, puts, callPremium, putPremium, underlyingPrice, dte } = data;

    let direction: "call" | "put" | null = null;
    let dominantPremium = 0;
    let opposingPremium = 0;
    let dominantContracts: FlowEntry[] = [];

    if (calls.length >= 2 && callPremium >= putPremium * 2) {
      direction = "call";
      dominantPremium = callPremium;
      opposingPremium = putPremium;
      dominantContracts = calls;
    } else if (puts.length >= 2 && putPremium >= callPremium * 2) {
      direction = "put";
      dominantPremium = putPremium;
      opposingPremium = callPremium;
      dominantContracts = puts;
    }

    if (!direction) continue;

    const ivValues = dominantContracts
      .map((f) => f.iv)
      .filter((v): v is number => v !== null);
    const avgIv =
      ivValues.length > 0
        ? ivValues.reduce((s, v) => s + v, 0) / ivValues.length
        : null;

    signals.push({
      symbol,
      expiry,
      dte,
      direction,
      sweepCount: dominantContracts.length,
      dominantPremium,
      opposingPremium,
      premiumRatio:
        opposingPremium > 0
          ? Math.min(dominantPremium / opposingPremium, 99)
          : 99,
      underlyingPrice,
      contracts: [...dominantContracts].sort(
        (a, b) => b.approxPremium - a.approxPremium
      ),
      avgIv,
    });
  }

  // Sort by total dominant premium descending (highest conviction first)
  return signals.sort((a, b) => b.dominantPremium - a.dominantPremium);
}

// ─── GET /discount-options/signals ────────────────────────────────────────

router.get("/discount-options/signals", async (req, res): Promise<void> => {
  try {
    const scan = await getFlowScan({ forceRefresh: false });
    const signals = computeSignals(scan.flows);
    res.json({ signals, scannedAt: scan.scannedAt, count: signals.length });
  } catch (err) {
    req.log?.error({ err }, "signals computation failed");
    res.status(500).json({ error: "Failed to compute signals." });
  }
});

// ─── GET /discount-options/flow/summary ───────────────────────────────────
// Returns summary stats from the latest cached scan without triggering a new scan.

router.get("/discount-options/flow/summary", async (req, res): Promise<void> => {
  try {
    const scan = await getFlowScan({ forceRefresh: false });
    const cacheAgeMs = getCacheAge();
    res.set("X-Cache-Age-Ms", String(cacheAgeMs ?? 0));
    res.json(scan.summary);
  } catch (err) {
    req.log?.error({ err }, "options flow summary failed");
    res.status(500).json({ error: "Failed to retrieve flow summary." });
  }
});

export default router;
