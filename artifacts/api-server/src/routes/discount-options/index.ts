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
  convictionScore: number;      // 0–100
  convictionLabel: string;      // Low | Moderate | Strong | Extreme
}

// ─── Conviction Score ─────────────────────────────────────────────────────
//
// Ranks how much genuine directional conviction a signal carries, 0–100.
//
// Components:
//   optionality  weighted-avg(timeValue / lastPrice) across dominant contracts.
//                Fraction of the option price that is pure directional premium.
//                OTM call = 1.0; slightly ITM = ~0.75; near-intrinsic = ~0.
//                Acts as a 0.5–1.0× multiplier on the base score so a tiny,
//                fully-OTM signal can't score 70+ on OTM-ness alone.
//
//   skew         min(premiumRatio / 10, 1) — how lopsided the C/P split is.
//                2:1 → 0.20 | 5:1 → 0.50 | 10:1+ → 1.00
//
//   breadth      min(sweepCount / 20, 1) — how many distinct strikes were swept.
//                2 sweeps → 0.10 | 10 → 0.50 | 20+ → 1.00
//
//   scale        log10-normalised total premium.
//                ~$20K → 0 | $1M → ~0.49 | $10M → ~0.76 | $100M → 1.00
//
//   urgency      max(0, 1 − dte/15) — short-DTE OTM bets must move NOW.
//                ≥15 DTE → 0 | 7 DTE → 0.53 | 3 DTE → 0.80
//
// baseScore = skew×0.35 + breadth×0.30 + scale×0.25 + urgency×0.10
// score     = round(clamp(baseScore × (0.50 + optionality×0.50)) × 100)

function computeConvictionScore(
  dominantPremium: number,
  premiumRatio: number,
  sweepCount: number,
  dte: number,
  contracts: FlowEntry[],
): { score: number; label: string } {
  // Weighted-average optionality across dominant contracts
  let totalPrem = 0;
  let tvPrem    = 0;
  for (const c of contracts) {
    const tvFrac = c.lastPrice > 0 ? Math.min(c.timeValue / c.lastPrice, 1) : 0;
    totalPrem += c.approxPremium;
    tvPrem    += c.approxPremium * tvFrac;
  }
  const optionality = totalPrem > 0 ? tvPrem / totalPrem : 0;

  const skew    = Math.min(premiumRatio / 10, 1);
  const breadth = Math.min(sweepCount / 20, 1);
  const scale   = Math.max(0, Math.min(
    (Math.log10(Math.max(dominantPremium, 1)) - 4.3) / 3.7,
    1,
  ));
  const urgency = Math.max(0, 1 - dte / 15);

  const baseScore  = skew * 0.35 + breadth * 0.30 + scale * 0.25 + urgency * 0.10;
  const multiplier = 0.50 + optionality * 0.50;
  const score      = Math.round(Math.max(0, Math.min(baseScore * multiplier, 1)) * 100);

  const label =
    score >= 80 ? "Extreme"  :
    score >= 60 ? "Strong"   :
    score >= 40 ? "Moderate" :
                  "Low";

  return { score, label };
}

function computeSignals(allFlows: FlowEntry[]): FlowSignal[] {
  // ── Quality filter ────────────────────────────────────────────────────────
  //
  // SIGNALS use a tighter ITM gate than the raw scanner (10% vs 35%).
  //
  // WHY: Deep ITM options near expiry trade at ≈ intrinsic value (underlying
  // price minus strike for calls). Example: NVDA $190 call when NVDA = $217
  // has intrinsic $27.89 and option price $27.46 — the time value is actually
  // *negative*, meaning this is an existing position being closed/exercised,
  // not a new directional bet. Counting vol × price × 100 as "premium" on
  // these contracts would make exercise and roll transactions look like fresh
  // bullish conviction and would massively undercount the opposing direction
  // (OTM puts are cheap, so a 35% ITM call stack looks like a 99:1 ratio even
  // when the real near-ATM activity is 50/50).
  //
  // Real institutional directional bets are placed in OTM and near-ATM options
  // where the entire option price IS the directional premium.
  const MAX_ITM_PCT = 10;

  const candidates = allFlows.filter(
    (f) =>
      f.dte > 0 &&
      f.dte <= 30 &&
      f.openInterest >= 10 &&
      (f.otmPct === null || f.otmPct >= -MAX_ITM_PCT)
  );

  // ── Step 1: Bucket ALL candidates by (symbol, expiry, contractType) ───────
  //
  // IMPORTANT: We bucket ALL contracts before applying the "≥ 2 sweeps"
  // requirement. This means the OPPOSING direction is always counted fully —
  // a single large put doesn't get zero-weighted just because there's no
  // second put contract in the same expiry. Only the DOMINANT direction
  // requires ≥ 2 entries (that's the "multiple sweeps" criterion).
  interface Bucket { contracts: FlowEntry[]; premium: number }
  const buckets = new Map<string, Bucket>();
  for (const f of candidates) {
    const key = `${f.symbol}|${f.expiry}|${f.contractType}`;
    const b = buckets.get(key) ?? { contracts: [], premium: 0 };
    b.contracts.push(f);
    b.premium += f.approxPremium;
    buckets.set(key, b);
  }

  // ── Step 2: Merge into (symbol, expiry) pairs ──────────────────────────────
  interface ExpiryAgg {
    calls: Bucket;
    puts: Bucket;
    underlyingPrice: number;
    dte: number;
  }
  const byExpiry = new Map<string, ExpiryAgg>();
  for (const [key, bucket] of buckets) {
    const parts = key.split("|");
    const symbol = parts[0];
    const expiry = parts[1];
    const contractType = parts[2] as "call" | "put";
    const expiryKey = `${symbol}|${expiry}`;
    const existing = byExpiry.get(expiryKey) ?? {
      calls: { contracts: [], premium: 0 },
      puts:  { contracts: [], premium: 0 },
      underlyingPrice: bucket.contracts[0]?.underlyingPrice ?? 0,
      dte: bucket.contracts[0]?.dte ?? 0,
    };
    if (contractType === "call") existing.calls = bucket;
    else existing.puts = bucket;
    byExpiry.set(expiryKey, existing);
  }

  // ── Step 3: Emit signals ───────────────────────────────────────────────────
  //
  // Signal criteria (all must hold):
  //   1. Dominant direction has ≥ 2 distinct contracts (multiple sweeps)
  //   2. Dominant side premium ≥ 2× opposing side premium
  //      Opposing side is ALL contracts in its bucket, not just ≥2-sweep ones.
  const signals: FlowSignal[] = [];
  for (const [expiryKey, data] of byExpiry) {
    const parts  = expiryKey.split("|");
    const symbol = parts[0];
    const expiry = parts[1];
    const { calls, puts, underlyingPrice, dte } = data;

    let direction: "call" | "put" | null = null;
    let dominantPremium = 0;
    let opposingPremium = 0;
    let dominantContracts: FlowEntry[] = [];

    if (calls.contracts.length >= 2 && calls.premium >= puts.premium * 2) {
      direction       = "call";
      dominantPremium = calls.premium;
      opposingPremium = puts.premium;
      dominantContracts = calls.contracts;
    } else if (puts.contracts.length >= 2 && puts.premium >= calls.premium * 2) {
      direction       = "put";
      dominantPremium = puts.premium;
      opposingPremium = calls.premium;
      dominantContracts = puts.contracts;
    }
    if (!direction) continue;

    const ivValues = dominantContracts
      .map((f) => f.iv)
      .filter((v): v is number => v !== null);
    const avgIv =
      ivValues.length > 0
        ? ivValues.reduce((s, v) => s + v, 0) / ivValues.length
        : null;

    const sortedContracts = [...dominantContracts].sort(
      (a, b) => b.approxPremium - a.approxPremium
    );
    const premiumRatio =
      opposingPremium > 0
        ? Math.min(dominantPremium / opposingPremium, 99)
        : 99;
    const { score, label } = computeConvictionScore(
      dominantPremium,
      premiumRatio,
      dominantContracts.length,
      dte,
      sortedContracts,
    );

    signals.push({
      symbol,
      expiry,
      dte,
      direction,
      sweepCount: dominantContracts.length,
      dominantPremium,
      opposingPremium,
      premiumRatio,
      underlyingPrice,
      contracts: sortedContracts,
      avgIv,
      convictionScore: score,
      convictionLabel: label,
    });
  }

  // Sort by conviction score descending — higher conviction first.
  return signals.sort((a, b) => b.convictionScore - a.convictionScore);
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
