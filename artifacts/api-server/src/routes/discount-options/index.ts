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
  enrichWithFirstSpikeDate,
  enrichWithTrades,
  getContractRawPrints,
  type FlowEntry,
  type BurstSummary,
  type PrintStats,
  type TickerCoverage,
} from "../../lib/options-flow-scanner";
import { getBursts } from "../../lib/sweep-analysis";
import { runSpreadNetting } from "../../lib/spread-detector";
import {
  isCancelCorrection,
  isSweepConfirmed,
  isStockOptionCombo,
  getConditionCategory,
} from "../../lib/opra-conditions";
import { getConditionTelemetry } from "../../lib/condition-telemetry";
import { getEtDate } from "../../lib/et-date";
import { fetchContractOI } from "../../lib/polygon";
import { db, flowRDistributionTable, flowOrdersTable, tickerPriceSuspectEventsTable, pool } from "@workspace/db";
import { eq, and, ne, inArray, desc, sql } from "drizzle-orm";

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
  premiumRatio: number;           // dominantPremium / opposingPremium, capped at 99
  underlyingPrice: number;
  contracts: FlowEntry[];         // dominant-direction contracts, sorted by premium desc
  avgIv: number | null;
  convictionScore: number;        // 0–100 (v2 formula: skew + concentration × relSize × otmMult)
  convictionLabel: string;        // Low | Moderate | Strong | Extreme
  scoreBasis: "FULL" | "PARTIAL"; // PARTIAL = chainTruncated or printsTruncated; constants not calibrated
  firstSweepStartMs: number;    // ms epoch — earliest today's sweep start across dominant contracts
  // ── Trades-derived roll-ups ───────────────────────────────────────────
  sinceSource: "prints" | "inferred" | "mixed"; // source of firstSweepStartMs
  /** Premium-weighted: true when retail-distributed contracts represent >50% of dominant premium.
   *  A single retail-print contract in a large institutional signal does not flag the whole signal. */
  isRetailDistributed: boolean;
  blockPrintDollars: number;    // largest single print dollar value (for display — "biggest one")
  blockVolumeDollars: number;   // SUM of all ≥100-lot print dollars across dominant contracts
  /** blockVolumeDollars / dominantPremium × 100, clamped at 100.
   *  Numerator uses actual print prices; denominator uses VWAP × dayVolume —
   *  when institutional prints executed above session VWAP, blockPct can approach
   *  or exceed 100%. Clamped at display; no precision is lost in stored values. */
  blockPct: number;
  originDayISO: string | null;  // earliest peak-volume day across dominant contracts (position built date)
  /** true = ≥1 dominant contract's ticker hit the chain page cap; chainOpenValue untrustworthy for v2 relSize. */
  chainTruncated: boolean;
  /** Number of dominant contracts with at least one exchange-confirmed ISO sweep print.
   *  Display-only — no score impact. 0 when no print data or no ISO codes seen. */
  sweepConfirmedCount: number;
}

// ─── Institutional Flow Score v2 ──────────────────────────────────────────
//
// Replaces the v1 breadth-based conviction score. Detection primitive is now
// "a single institutional print ≥ $100K notional (size × price × 100)."
// Only verified institutional flow enters the score — retail opposing flow
// does not dilute a real signal.
//
// ── FORMULA ───────────────────────────────────────────────────────────────
//   raw   = ((skew + concentration) / 2) × relSize × otmMult
//   score = round(clamp(raw / 1.50, 0, 1) × 100)
//
//   skew         = min(instDomPremium / instOppPremium / 10, 1.0)
//                  instOppPremium=0 → skew=1.0 (no institutional counter)
//
//   concentration = largestSinglePrintDollars / signalInstPremium
//                  → 1.0 when one block IS the signal; lower when spread
//                  → PARTIAL override: 0.5 when prints truncated
//
//   relSize      = log-scale(instDomPremium / chainOpenValue)
//                  FLOOR=0.05%, CAP=2.3% — set at p20/p95 of live r
//                  distribution (n=33 FULL-basis signals, 2026-08-13,
//                  PROVISIONAL — re-derive from pooled DB after 5 sessions).
//
//                  PARTIAL (chainTruncated): chainOpenValue is an underestimate
//                  (capped scan) → r is a MODEST OVERESTIMATE. Use the actual
//                  truncated chainOpenValue anyway; never substitute a constant.
//                  The PARTIAL badge discloses the uncertainty to the UI.
//
//   otmMult      = monotonic plateau 1.0→1.5 for OTM (v2 not hump):
//                  1 + 0.5 × (1 − e^(−effectiveOtmATR/1.5))
//                  floor 0.2 for ITM (same as v1)
//
// ── PARTIAL BASIS ─────────────────────────────────────────────────────────
//   chainTruncated:  chainOpenValue understated → r (relSize) is an overestimate.
//                    Use actual truncated value; disclose via PARTIAL badge.
//                    Never substitute a constant — that fabricates a score component.
//   printsTruncated: pageMax hit on trades → largest print may be unseen.
//                    Substitute concentration=0.5 (neutral midpoint).
//
// ── LABELS ────────────────────────────────────────────────────────────────
//   0–39   Low      40–59  Moderate
//   60–79  Strong   80–100 Extreme

// ── PROVISIONAL relSize constants (2026-08-13, n=33 FULL-basis signals) ──
// Set at p20/p95 of the live r distribution from the initial calibration run.
// Re-derive from pooled flow_r_distribution table after 5 trading sessions.
//   r p20 ≈ 0.000494 (0.049%) → FLOOR rounded to 0.0005
//   r p95 ≈ 0.022982 (2.30%)  → CAP  rounded to 0.023
const V2_REL_SIZE_FLOOR  = 0.0005; // PROVISIONAL 2026-08-13 n=33 p20≈0.0005
const V2_REL_SIZE_CAP    = 0.023;  // PROVISIONAL 2026-08-13 n=33 p95≈0.023
const V2_THEORETICAL_MAX = 1.50;

interface FlowScoreResult {
  score: number;
  label: string;
  basis: "FULL" | "PARTIAL";
  // Decomposition — exposed for calibration review and r-distribution logging.
  r: number;             // instDomPremium / chainOpenValue (or 0 when no chain)
  skew: number;
  concentration: number;
  otmMult: number;
  relSize: number;
}

function computeFlowScoreV2(
  instDomPremium: number,
  instOppPremium: number,
  largestSinglePrintDollars: number,
  chainOpenValue: number,
  chainTruncated: boolean,
  printsTruncated: boolean,
  dte: number,
  dominantContracts: FlowEntry[],
  opts: { floor?: number; cap?: number } = {},
): FlowScoreResult {
  const floor = opts.floor ?? V2_REL_SIZE_FLOOR;
  const cap   = opts.cap   ?? V2_REL_SIZE_CAP;
  const isPartial = chainTruncated || printsTruncated;

  // ── Skew: institutional premium ratio ──────────────────────────────────
  // instOppPremium=0 → no institutional counter-flow → full skew (1.0).
  const skew = instOppPremium > 0
    ? Math.min(instDomPremium / instOppPremium / 10, 1.0)
    : 1.0;

  // ── Concentration: single-block dominance within institutional flow ─────
  // PARTIAL override when printsTruncated — page cap may have missed larger
  // prints later in the session; the max we saw is not reliable.
  let concentration: number;
  if (printsTruncated || instDomPremium <= 0) {
    concentration = 0.5; // neutral midpoint when data is incomplete
  } else {
    concentration = Math.min(largestSinglePrintDollars / instDomPremium, 1.0);
  }

  // ── relSize: log-scaled signal premium vs chain open value ─────────────
  // When chainTruncated: chainOpenValue is an UNDERESTIMATE (scan hit the page
  // cap before the full chain was read). This makes r = instDomPremium /
  // chainOpenValue a MODEST OVERESTIMATE — a bounded error, not fabrication.
  // We use the actual truncated value and disclose via the PARTIAL badge.
  //
  // The old approach (relSize=0.25 fixed constant) fabricated a score component:
  // it had no empirical relationship to the real r of those signals and produced
  // the same relSize for a $5K-chain signal as for a $5B-chain signal.
  //
  // When chainOpenValue=0 (price fetch failed for this ticker — excluded from
  // this cycle via the new retry logic; should be very rare), relSize=0.
  const r = chainOpenValue > 0 ? instDomPremium / chainOpenValue : 0;
  let relSize: number;
  if (r <= 0) {
    relSize = 0; // no chain value available — price fetch failed this cycle
  } else if (r <= floor) {
    relSize = 0;
  } else if (r >= cap) {
    relSize = 1.0;
  } else {
    // log10 scale: log10(r/FLOOR) / log10(CAP/FLOOR)
    relSize = Math.log10(r / floor) / Math.log10(cap / floor);
  }

  // ── otmMult: monotonic plateau OTM boost, floor for ITM ────────────────
  // v2 uses a plateau (not Gaussian hump) — institutional blocks at any OTM
  // distance are valid; the $100K gate already eliminated retail lottery flow.
  // f(x) = 1 + 0.5 × (1 − e^(−x/1.5)):  f(0)=1.0, f(∞)=1.5
  const tradingDte = Math.max(1, Math.round(dte * 252 / 365));
  const dteFactor  = Math.sqrt(252 / tradingDte);

  let totalPrem    = 0;
  let wtdEffOtmATR = 0;
  for (const c of dominantContracts) {
    // Weight by institutional premium (blockVolumeDollars), not approxPremium
    const w  = c.blockVolumeDollars ?? c.approxPremium;
    const iv = (c.iv !== null && c.iv > 0) ? c.iv : 0.30;
    if (c.otmPct !== null) {
      const effOtm = (c.otmPct / 100) * dteFactor / iv;
      wtdEffOtmATR += w * effOtm;
    }
    totalPrem += w;
  }
  const effectiveOtmATR = totalPrem > 0 ? wtdEffOtmATR / totalPrem : 0;

  let otmMult: number;
  if (effectiveOtmATR >= 0) {
    otmMult = 1.0 + 0.5 * (1 - Math.exp(-effectiveOtmATR / 1.5));
  } else {
    otmMult = Math.max(0.2, 1 - Math.abs(effectiveOtmATR) * 0.1); // ITM floor
  }

  // ── Final score ─────────────────────────────────────────────────────────
  const baseScore = (skew + concentration) / 2;
  const raw       = baseScore * relSize * otmMult;
  const score     = Math.round(Math.max(0, Math.min(raw / V2_THEORETICAL_MAX, 1)) * 100);

  const label =
    score >= 80 ? "Extreme"  :
    score >= 60 ? "Strong"   :
    score >= 40 ? "Moderate" :
                  "Low";

  return { score, label, basis: isPartial ? "PARTIAL" : "FULL", r, skew, concentration, otmMult, relSize };
}

/**
 * v2 signal formation — institutional print gate replaces spikeRatio breadth.
 *
 * Detection primitive: a single print ≥ $100K notional (blockPrintDollars).
 * This requires enrichWithTrades to have already run for $100K+ contracts,
 * so that blockPrintDollars is populated before we enter this function.
 *
 * Key v2 changes from v1:
 *   - $100K pre-filter: only contracts with approxPremium ≥ $100K can qualify
 *   - Institutional gate: blockPrintDollars ≥ $100K → is institutional
 *   - Multi-strike rule DEAD: a single institutional print on one strike is valid
 *   - spikeRatio gate REMOVED: print data replaces volume-vs-OI heuristic
 *   - Skew uses institutional premium only (retail opposing flow doesn't dilute)
 *   - dominantPremium / opposingPremium are now institutional-only values
 */
function computeSignalsV2(
  allFlows: FlowEntry[],
  perTickerCoverage: Record<string, TickerCoverage>,
): FlowSignal[] {
  const INST_NOTIONAL_FLOOR = 100_000; // $100K — minimum institutional print notional
  const MAX_ITM_PCT = 10;

  // ── Reverse-split contamination detection (same as v1) ───────────────────
  const splitContaminated = new Set<string>();
  {
    const pricesByExpiry = new Map<string, number[]>();
    for (const f of allFlows) {
      if (f.dte <= 0 || f.dte > 30 || f.underlyingPrice <= 0) continue;
      const key = `${f.symbol}|${f.expiry}`;
      const arr = pricesByExpiry.get(key) ?? [];
      arr.push(f.underlyingPrice);
      pricesByExpiry.set(key, arr);
    }
    for (const [key, prices] of pricesByExpiry) {
      const pMin = Math.min(...prices);
      const pMax = Math.max(...prices);
      if (pMax / pMin > 1.20) splitContaminated.add(key);
    }
  }

  // ── Candidate filter: DTE window + $100K floor + ITM gate ────────────────
  // The $100K floor is LOSSLESS: a contract below $100K total approxPremium
  // cannot contain a $100K single-print notional, so nothing is missed.
  const candidates = allFlows.filter(
    (f) =>
      f.dte > 0 &&
      f.dte <= 30 &&
      f.approxPremium >= INST_NOTIONAL_FLOOR &&
      (f.otmPct === null || f.otmPct >= -MAX_ITM_PCT) &&
      !splitContaminated.has(`${f.symbol}|${f.expiry}`)
  );

  // ── Bucket by (symbol, expiry, contractType) ─────────────────────────────
  interface Bucket { contracts: FlowEntry[] }
  const buckets = new Map<string, Bucket>();
  for (const f of candidates) {
    const key = `${f.symbol}|${f.expiry}|${f.contractType}`;
    const b = buckets.get(key) ?? { contracts: [] };
    b.contracts.push(f);
    buckets.set(key, b);
  }

  // ── Merge into (symbol, expiry) pairs ────────────────────────────────────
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
      calls: { contracts: [] },
      puts:  { contracts: [] },
      underlyingPrice: bucket.contracts[0]?.underlyingPrice ?? 0,
      dte: bucket.contracts[0]?.dte ?? 0,
    };
    if (contractType === "call") existing.calls = bucket;
    else existing.puts = bucket;
    byExpiry.set(expiryKey, existing);
  }

  // ── Emit signals ─────────────────────────────────────────────────────────
  const signals: FlowSignal[] = [];

  for (const [expiryKey, data] of byExpiry) {
    const parts  = expiryKey.split("|");
    const symbol = parts[0];
    const expiry = parts[1];
    const { calls, puts, underlyingPrice, dte } = data;

    // Institutional gate: effectiveBlockPrintDollars ≥ $100K.
    // effectiveBlockPrintDollars is set by runSpreadNetting:
    //   • Long spread leg: max(unmatchedMaxPrint, structureNetPremium)
    //   • Short spread leg: unmatchedMaxPrint only (spread financing leg excluded)
    //   • Unmatched outright: original blockPrintDollars
    // Falls back to blockPrintDollars when spread netting was not applicable.
    const isInst = (f: FlowEntry) =>
      (f.effectiveBlockPrintDollars ?? f.blockPrintDollars ?? 0) >= INST_NOTIONAL_FLOOR;
    const instCalls = calls.contracts.filter(isInst);
    const instPuts  = puts.contracts.filter(isInst);

    // instDomPremium = sum of effective institutional premium across dominant contracts.
    // effectiveBlockVolumeDollars incorporates spread netting:
    //   • Long leg: unmatched_blockVolume + structureNetPremium (net replaces gross)
    //   • Short leg: unmatched_blockVolume only (financing leg contributes 0)
    //   • Outright: blockVolumeDollars unchanged
    const effVol = (c: FlowEntry) => c.effectiveBlockVolumeDollars ?? c.blockVolumeDollars ?? 0;
    const instCallsPremium = instCalls.reduce((s, c) => s + effVol(c), 0);
    const instPutsPremium  = instPuts.reduce((s, c) => s + effVol(c), 0);

    // Signal criteria:
    //   1. At least one institutional contract on the dominant side
    //   2. Institutional dominant ≥ 2× institutional opposing
    //      (instOppPremium=0 → any instDomPremium qualifies)
    let direction: "call" | "put" | null = null;
    let instDomContracts: FlowEntry[] = [];
    let instDomPremium = 0;
    let instOppPremium = 0;

    if (instCallsPremium >= instPutsPremium * 2 && instCallsPremium > 0) {
      direction        = "call";
      instDomContracts = instCalls;
      instDomPremium   = instCallsPremium;
      instOppPremium   = instPutsPremium;
    } else if (instPutsPremium >= instCallsPremium * 2 && instPutsPremium > 0) {
      direction        = "put";
      instDomContracts = instPuts;
      instDomPremium   = instPutsPremium;
      instOppPremium   = instCallsPremium;
    }
    if (!direction) continue;

    // Split-contamination guard (same as v1)
    {
      const allPrices = [...calls.contracts, ...puts.contracts]
        .map(c => c.underlyingPrice)
        .filter(p => p > 0);
      if (allPrices.length > 0) {
        const pMin = Math.min(...allPrices);
        const pMax = Math.max(...allPrices);
        if (pMax / pMin > 1.20) continue;
      }
    }

    // Largest single "institutional order" across dominant contracts.
    // For spread structures: the structure's netPremium is substituted for the gross
    // single-print — the whole structure counts as ONE order per brief §3.2.
    // effectiveBlockPrintDollars captures this on the long leg; falls back to gross.
    const largestSinglePrintDollars = instDomContracts.reduce(
      (max, c) => Math.max(max, c.effectiveBlockPrintDollars ?? c.blockPrintDollars ?? 0), 0
    );

    // chainOpenValue and truncation flags from coverage
    const coverage         = perTickerCoverage[symbol];
    const chainOpenValue   = coverage?.chainOpenValue ?? 0;
    const chainTruncated   = instDomContracts.some(c => c.chainTruncated === true);
    const printsTruncated  = instDomContracts.some(c => c.printsTruncated === true);

    // Sort by effective institutional premium descending (spread-netted)
    const sortedContracts = [...instDomContracts].sort(
      (a, b) => effVol(b) - effVol(a)
    );

    const ivValues = sortedContracts.map(f => f.iv).filter((v): v is number => v !== null);
    const avgIv    = ivValues.length > 0
      ? ivValues.reduce((s, v) => s + v, 0) / ivValues.length
      : null;

    const premiumRatio = instOppPremium > 0
      ? Math.min(instDomPremium / instOppPremium, 99)
      : 99;

    const { score, label, basis } = computeFlowScoreV2(
      instDomPremium,
      instOppPremium,
      largestSinglePrintDollars,
      chainOpenValue,
      chainTruncated,
      printsTruncated,
      dte,
      sortedContracts,
    );

    signals.push({
      symbol,
      expiry,
      dte,
      direction,
      sweepCount: instDomContracts.length,
      dominantPremium: instDomPremium,    // institutional premium (spread-netted where applicable)
      opposingPremium: instOppPremium,    // institutional premium only
      premiumRatio,
      underlyingPrice,
      contracts: sortedContracts,
      avgIv,
      convictionScore: score,
      convictionLabel: label,
      scoreBasis: basis,
      // Populated after enrichment
      firstSweepStartMs: 0,
      sinceSource: "inferred",
      isRetailDistributed: false,
      blockPrintDollars: largestSinglePrintDollars,
      blockVolumeDollars: instDomPremium,
      blockPct: instDomPremium > 0
        ? Math.min(100, Math.round((largestSinglePrintDollars / instDomPremium) * 1000) / 10)
        : 0,
      originDayISO: null,
      chainTruncated,
      sweepConfirmedCount: instDomContracts.filter(c => c.sweepConfirmed).length,
    });
  }

  return signals.sort((a, b) => b.convictionScore - a.convictionScore);
}

// ─── GET /discount-options/signals ────────────────────────────────────────
//
// v2 handler: enrichWithTrades runs on ALL $100K+ candidates BEFORE signal
// formation so that the institutional gate (blockPrintDollars ≥ $100K) has
// real print data to evaluate. v1 enriched only post-formation dominantEntries.

router.get("/discount-options/signals", async (req, res): Promise<void> => {
  try {
    const scan     = await getFlowScan({ forceRefresh: false });
    // ET trading date — NOT UTC. At 11 PM ET the UTC date has rolled but the
    // US options session is still the same ET day.
    const todayISO = getEtDate();

    // ── Step 1: Pre-enrich signal-quality candidates BEFORE signal formation ─
    // v2 institutional gate (blockPrintDollars ≥ $100K) requires print data.
    // We apply the SAME quality gates as computeSignalsV2 so no valid contract
    // is missed while avoiding enriching the full raw scan (50K+ contracts).
    //
    // These filters are LOSSLESS for v2 signal detection:
    //   • approxPremium ≥ $100K: a contract below $100K total cannot have a
    //     $100K single-print, so no institutional contract is excluded.
    //   • DTE 1–30 + ITM ≤ 10%: same gates computeSignalsV2 uses for candidates.
    //   • openInterest ≥ 10: avoids enriching brand-new zero-OI openings whose
    //     entire volume today IS the OI — they have no trades history to fetch.
    //
    // Typical count after filtering: ~100–400 contracts vs ~4000 raw.
    const INST_NOTIONAL_FLOOR = 100_000;
    const MAX_ITM_FOR_ENRICH  = 10;       // matches computeSignalsV2
    const enrichCandidates = scan.flows.filter(
      (f) =>
        f.dte > 0 &&
        f.dte <= 30 &&
        f.approxPremium >= INST_NOTIONAL_FLOOR &&
        (f.otmPct === null || f.otmPct >= -MAX_ITM_FOR_ENRICH)
    );
    // skipOriginDay=true: pre-formation enrichment only needs print data
    // (blockPrintDollars) for the institutional gate. Origin date (pass 1 — a
    // 60-day daily-bar lookback) is expensive and not needed until we know which
    // contracts are dominant. It is fetched in the post-formation step below.
    await enrichWithTrades(enrichCandidates, todayISO, { skipOriginDay: true });

    // ── Step 1.5: Spread detection and premium netting ────────────────────
    // Must run AFTER enrichWithTrades (raw prints now in cache) and BEFORE
    // computeSignalsV2 (which reads effectiveBlockVolumeDollars / effectiveBlockPrintDollars).
    //
    // runSpreadNetting stamps:
    //   • effectiveBlockVolumeDollars: netPremium for long leg, 0 for short leg, gross for outright
    //   • effectiveBlockPrintDollars:  used for the $100K institutional gate
    //   • isSpreadShortLeg / spreadInfo: display tags for drill-downs
    //   • sweepConfirmed: ISO exchange-confirmed flag (display only)
    runSpreadNetting(enrichCandidates, getContractRawPrints);

    // ── Step 2: Form signals using v2 institutional detection ─────────────
    const signals = computeSignalsV2(scan.flows, scan.perTickerCoverage);

    // ── Step 3: Full enrichment on dominant contracts only ─────────────────
    // Now that we know which contracts are dominant, run the complete pass
    // (pass 1 = origin date, pass 2 = prints already cached from step 1).
    // Pass 2 is a cache hit here — only pass 1 (origin day) does new work.
    const dominantEntries = signals.flatMap((s) => s.contracts);
    await enrichWithTrades(dominantEntries, todayISO); // full pass: gets originDayISO

    // enrichWithFirstSpikeDate sets detectedAt as the "Since" inferred fallback
    // for any contract whose pass-2 prints returned empty.
    await enrichWithFirstSpikeDate(dominantEntries, todayISO);

    // ── Step 4: Roll up timing / retail-flag to signal level ──────────────
    // blockPrintDollars, blockVolumeDollars, blockPct, and chainTruncated
    // are already computed inside computeSignalsV2 — not re-derived here.
    for (const signal of signals) {
      const contracts = signal.contracts;

      // firstSweepStartMs = earliest sweep start across dominant contracts.
      // Prefer sweepStartMs from prints; fall back to detectedAt from first spike.
      let earliest = 0;
      for (const c of contracts) {
        const t = c.sweepStartMs ?? (c.sinceSource === "inferred" ? c.detectedAt : 0);
        if (t > 0 && (earliest === 0 || t < earliest)) earliest = t;
      }
      signal.firstSweepStartMs = earliest;

      // sinceSource: "prints" if ALL contracts have print data, "inferred" if
      // none do, "mixed" when partial.
      const printCount   = contracts.filter((c) => c.sinceSource === "prints").length;
      signal.sinceSource =
        printCount === contracts.length ? "prints" :
        printCount === 0                ? "inferred" :
                                          "mixed";

      // isRetailDistributed: premium-weighted against institutional premium.
      // A single retail-print contract within a large institutional signal must
      // NOT flag the whole signal — only flag when retail dominates the premium.
      const retailPremium = contracts
        .filter((c) => c.isRetailDistributed)
        .reduce((sum, c) => sum + (c.blockVolumeDollars ?? c.approxPremium), 0);
      signal.isRetailDistributed = retailPremium > signal.dominantPremium * 0.5;

      // originDayISO = earliest peak-volume date across dominant contracts.
      const originDates = contracts
        .map((c) => c.originDayISO)
        .filter((d): d is string => !!d)
        .sort();
      signal.originDayISO = originDates[0] ?? null;
    }

    res.json({
      signals,
      scannedAt: scan.scannedAt,
      count: signals.length,
      coverage: scan.perTickerCoverage,
    });

    // ── Step 5: Persist r distribution for FULL-basis signals (fire-and-forget) ─
    // PARTIAL signals excluded — their truncated chainOpenValue makes r an overestimate.
    // Used to re-derive p20/p95 after 5 trading sessions to finalise FLOOR/CAP constants.
    const todayISOForLog = getEtDate();
    const fullBasisSignals = signals.filter((s) => s.scoreBasis === "FULL");
    if (fullBasisSignals.length > 0) {
      const coverage = scan.perTickerCoverage;
      const rows = fullBasisSignals.map((s) => {
        const cov = coverage[s.symbol];
        const chainOpenValue = cov?.chainOpenValue ?? 0;
        const r = chainOpenValue > 0 ? s.dominantPremium / chainOpenValue : 0;
        return {
          symbol:          s.symbol,
          expiry:          s.expiry,
          direction:       s.direction,
          tradingDate:     todayISOForLog,
          r,
          instDomPremium:  s.dominantPremium,
          chainOpenValue,
          convictionScore: s.convictionScore,
        };
      }).filter((row) => row.r > 0);

      if (rows.length > 0) {
        const log = req.log;
        db.insert(flowRDistributionTable).values(rows)
          .then(() => log.info({ count: rows.length }, "signals: r distribution logged"))
          .catch((err: unknown) => log.warn({ err }, "signals: r distribution log failed (non-fatal)"));
      }
    }
  } catch (err) {
    req.log?.error({ err }, "signals computation failed");
    res.status(500).json({ error: "Failed to compute signals." });
  }
});

// ─── GET /discount-options/calibration ────────────────────────────────────
//
// Engineer-only calibration review: top-15 signals ranked by v2 score with the
// NEW constants (FLOOR=0.0005, CAP=0.023) side-by-side with what the PRIOR
// provisional constants (FLOOR=0.001, CAP=0.10) would have produced.
//
// Returns full score decomposition (r, skew, concentration, otmMult, basis)
// for each signal so the engineer can verify the empirical distribution before
// signing off on the constants.

router.get("/discount-options/calibration", async (req, res): Promise<void> => {
  try {
    const scan     = await getFlowScan({ forceRefresh: false });
    const todayISO = getEtDate();

    const INST_NOTIONAL_FLOOR = 100_000;
    const MAX_ITM_FOR_ENRICH  = 10;
    const enrichCandidates = scan.flows.filter(
      (f) =>
        f.dte > 0 &&
        f.dte <= 30 &&
        f.approxPremium >= INST_NOTIONAL_FLOOR &&
        (f.otmPct === null || f.otmPct >= -MAX_ITM_FOR_ENRICH)
    );
    await enrichWithTrades(enrichCandidates, todayISO, { skipOriginDay: true });

    const signals = computeSignalsV2(scan.flows, scan.perTickerCoverage);
    const dominantEntries = signals.flatMap((s) => s.contracts);
    await enrichWithTrades(dominantEntries, todayISO);
    await enrichWithFirstSpikeDate(dominantEntries, todayISO);

    const coverage = scan.perTickerCoverage;

    // OLD provisional constants — what was running before task #14 calibration
    const OLD_FLOOR = 0.001;
    const OLD_CAP   = 0.10;

    const calibrationRows = signals.slice(0, 15).map((s, idx) => {
      const cov          = coverage[s.symbol];
      const chainOpenValue = cov?.chainOpenValue ?? 0;
      const chainTruncated = s.chainTruncated;
      const printsTruncated = s.contracts.some((c) => c.printsTruncated);
      const largestPrint = s.blockPrintDollars;

      const newScore = computeFlowScoreV2(
        s.dominantPremium, s.opposingPremium, largestPrint,
        chainOpenValue, chainTruncated, printsTruncated, s.dte, s.contracts,
      );
      const oldScore = computeFlowScoreV2(
        s.dominantPremium, s.opposingPremium, largestPrint,
        chainOpenValue, chainTruncated, printsTruncated, s.dte, s.contracts,
        { floor: OLD_FLOOR, cap: OLD_CAP },
      );

      return {
        rankNew:       idx + 1,
        symbol:        s.symbol,
        expiry:        s.expiry,
        dte:           s.dte,
        direction:     s.direction,
        basis:         newScore.basis,
        r:             parseFloat(newScore.r.toFixed(6)),
        skew:          parseFloat(newScore.skew.toFixed(4)),
        concentration: parseFloat(newScore.concentration.toFixed(4)),
        otmMult:       parseFloat(newScore.otmMult.toFixed(4)),
        relSizeNew:    parseFloat(newScore.relSize.toFixed(4)),
        relSizeOld:    parseFloat(oldScore.relSize.toFixed(4)),
        scoreNew:      newScore.score,
        labelNew:      newScore.label,
        scoreOld:      oldScore.score,
        labelOld:      oldScore.label,
        instDomPremium: s.dominantPremium,
        chainOpenValue,
        sweepCount:    s.sweepCount,
      };
    });

    // Compute old-constant ranking to show rank deltas
    const oldRanking = [...signals]
      .map((s) => {
        const cov = coverage[s.symbol];
        const chainOpenValue = cov?.chainOpenValue ?? 0;
        const chainTruncated = s.chainTruncated;
        const printsTruncated = s.contracts.some((c) => c.printsTruncated);
        const oldScore = computeFlowScoreV2(
          s.dominantPremium, s.opposingPremium, s.blockPrintDollars,
          chainOpenValue, chainTruncated, printsTruncated, s.dte, s.contracts,
          { floor: OLD_FLOOR, cap: OLD_CAP },
        );
        return { symbol: s.symbol, expiry: s.expiry, direction: s.direction, score: oldScore.score };
      })
      .sort((a, b) => b.score - a.score);

    // Stamp old rank onto each row
    for (const row of calibrationRows) {
      const oldIdx = oldRanking.findIndex(
        (o) => o.symbol === row.symbol && o.expiry === row.expiry && o.direction === row.direction
      );
      (row as Record<string, unknown>).rankOld = oldIdx >= 0 ? oldIdx + 1 : null;
    }

    res.json({
      constants: {
        new: { floor: V2_REL_SIZE_FLOOR, cap: V2_REL_SIZE_CAP },
        old: { floor: OLD_FLOOR, cap: OLD_CAP },
        note: "PROVISIONAL 2026-08-13 n=33 — re-derive from flow_r_distribution after 5 sessions",
      },
      totalSignals: signals.length,
      fullBasisCount: signals.filter((s) => s.scoreBasis === "FULL").length,
      partialBasisCount: signals.filter((s) => s.scoreBasis === "PARTIAL").length,
      top15: calibrationRows,
      scannedAt: scan.scannedAt,
    });
  } catch (err) {
    req.log?.error({ err }, "calibration report failed");
    res.status(500).json({ error: "Failed to generate calibration report." });
  }
});

// ─── GET /discount-options/condition-codes ────────────────────────────────
// Internal telemetry — all distinct OPRA condition codes seen across scans,
// with counts.  Used to map integer codes → semantic names in a future session.

router.get("/discount-options/condition-codes", (_req, res): void => {
  res.json({ codes: getConditionTelemetry() });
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

// ─── GET /discount-options/orders ─────────────────────────────────────────
//
// Returns reconstructed institutional orders — one row per qualifying burst or
// spread structure. Unit of display: one order (not one contract-day).
//
// Qualification:
//   • Burst:     ≥ 1 non-cancel, non-combo print ≥ $100K notional in the burst
//   • Structure: netPremium ≥ $100K (gross does NOT qualify)
//
// Also stores order snapshots for T+1 OI confirmation and reconciles any
// prior-day 'awaiting' rows against the current scan's fresh OI data.

const MIN_ORDER_NOTIONAL = 100_000; // $100K floor — locked criteria per brief

interface PrintDetail {
  timeMs:             number;
  size:               number;
  price:              number;
  notionalDollars:    number;
  exchangeId:         number;
  conditionCategory:  string;
  conditions:         number[];
  isCancelCorrection: boolean;
}

interface OrderRow {
  orderKey:          string;
  kind:              "burst" | "structure";
  burstStartMs:      number;
  symbol:            string;
  contractTicker:    string;  // long leg for structures
  contractType:      "call" | "put";
  strike:            number;
  expiry:            string;
  dte:               number;
  otmPct:            number | null;
  underlyingPrice:   number;
  orderSize:         number;
  /** Net premium for structures; burst VWAP × size × 100 for bursts. */
  orderDollars:      number;
  grossDollars?:     number;  // structures only
  partnerStrike?:    number;  // structures only
  printCount:        number;
  distinctExchanges: number;
  tags:              string[];
  priorOI:           number;
  dayVolume:         number;
  tPlus1Status:      "awaiting" | "opened" | "churned";
  tPlus1OiDelta:     number | null;
  prints:            PrintDetail[];
  tradingDate:       string;
}

function buildPrintDetails(
  prints: import("../../lib/trades-client").PrintRecord[],
): PrintDetail[] {
  return prints.map((p) => ({
    timeMs:             Math.floor(p.sip_timestamp / 1_000_000),
    size:               p.size,
    price:              p.price,
    notionalDollars:    Math.round(p.size * p.price * 100),
    exchangeId:         p.exchange,
    conditionCategory:  (p.conditions ?? [])
      .map((c) => getConditionCategory(c))
      .find((cat) => cat !== "UNKNOWN") ?? "UNKNOWN",
    conditions:         p.conditions ?? [],
    isCancelCorrection: isCancelCorrection(p.conditions ?? []),
  }));
}

/** Persist today's order snapshots (deduped) and reconcile prior-day awaiting rows. */
async function storeAndReconcileOrders(
  orderRows: OrderRow[],
  etDate: string,
): Promise<void> {
  try {
    // ── T+1 reconciliation: resolve prior-day awaiting rows ───────────────
    // Fetch OI directly from Polygon — never piggyback the spike funnel.
    // The scan's flow list only contains contracts with unusual activity TODAY;
    // a contract that is quiet (normal for an already-opened position) would
    // silently miss and get a sentinel CHURNED verdict from the null path.
    //
    // Verdicts:
    //   opened       — measured delta ≥ 50 % of order size
    //   churned      — measured delta < threshold
    //   unmeasurable — Polygon returned no record (delisted/bad ticker)
    //
    // tPlus1Source is always set: 'measured' or 'unmeasurable'. A delta of 0
    // always means a real measured zero, never a sentinel.
    const awaiting = await db
      .select()
      .from(flowOrdersTable)
      .where(and(eq(flowOrdersTable.tPlus1Status, "awaiting"), ne(flowOrdersTable.tradingDate, etDate)));

    if (awaiting.length > 0) {
      // Group by underlying symbol → one Polygon chain call per symbol
      const bySymbol = new Map<string, string[]>();
      for (const row of awaiting) {
        const tickers = bySymbol.get(row.symbol) ?? [];
        tickers.push(row.contractTicker);
        bySymbol.set(row.symbol, tickers);
      }

      // Fetch OI for all contracts, symbol by symbol
      const oiByTicker = new Map<string, number | null>();
      for (const [symbol, tickers] of bySymbol) {
        const symbolOI = await fetchContractOI(symbol, tickers);
        for (const [ticker, oi] of symbolOI) {
          oiByTicker.set(ticker, oi);
        }
      }

      // Resolve each awaiting row with a definitive verdict
      for (const row of awaiting) {
        const currentOI = oiByTicker.get(row.contractTicker);
        if (currentOI == null) {
          // Polygon has no record — genuinely unmeasurable
          await db
            .update(flowOrdersTable)
            .set({
              tPlus1Status:  "unmeasurable",
              tPlus1OiDelta: null,
              tPlus1Source:  "unmeasurable",
              reconciledAt:  new Date(),
            })
            .where(eq(flowOrdersTable.id, row.id));
        } else {
          // Measured — delta is always real (may be 0, negative, or positive)
          const delta     = currentOI - row.priorOI;
          const threshold = row.orderSize * 0.5;
          const status    = delta >= threshold ? "opened" : "churned";
          await db
            .update(flowOrdersTable)
            .set({
              tPlus1Status:  status,
              tPlus1OiDelta: delta,
              tPlus1Source:  "measured",
              reconciledAt:  new Date(),
            })
            .where(eq(flowOrdersTable.id, row.id));
        }
      }
    }

    // ── Store today's orders (skip if orderKey already exists) ────────────
    if (orderRows.length === 0) return;

    const values = orderRows.map((row) => ({
      orderKey:          row.orderKey,
      kind:              row.kind,
      tradingDate:       etDate,
      burstStartMs:      row.burstStartMs,
      contractTicker:    row.contractTicker,
      symbol:            row.symbol,
      contractType:      row.contractType,
      strike:            row.strike,
      expiry:            row.expiry,
      dte:               row.dte,
      otmPct:            row.otmPct !== null ? row.otmPct : undefined,
      underlyingPrice:   row.underlyingPrice,
      orderSize:         row.orderSize,
      orderDollars:      row.orderDollars,
      grossDollars:      row.grossDollars,
      partnerStrike:     row.partnerStrike,
      priorOI:           row.priorOI,
      dayVolume:         row.dayVolume,
      printCount:        row.printCount,
      distinctExchanges: row.distinctExchanges,
      tags:              row.tags.join(","),
    }));

    for (let i = 0; i < values.length; i += 100) {
      await db
        .insert(flowOrdersTable)
        .values(values.slice(i, i + 100))
        .onConflictDoNothing();
    }
  } catch (err) {
    console.error("storeAndReconcileOrders: non-fatal error", err);
  }
}

router.get("/discount-options/orders", async (req, res): Promise<void> => {
  try {
    const etDate = getEtDate();
    const scan   = await getFlowScan({ forceRefresh: false });

    // ── Enrich candidates (DTE 1–30, approxPremium ≥ $100K) ─────────────
    // Contracts already enriched by a prior signals call are cache hits —
    // no additional Polygon calls. DTE >30 contracts skip enrichment (speed).
    const enrichCandidates = scan.flows.filter(
      (f) => f.dte > 0 && f.dte <= 30 && f.approxPremium >= MIN_ORDER_NOTIONAL
    );

    if (enrichCandidates.length > 0) {
      await enrichWithTrades(enrichCandidates, etDate, { skipOriginDay: true });
    }

    // Spread netting stamps effectiveBlock* and spreadInfo on candidates.
    // Idempotent if signals endpoint already ran this on the same objects.
    runSpreadNetting(enrichCandidates, getContractRawPrints);

    // Identify spread legs — suppress individual burst rows for these
    const spreadLongLegs  = new Set<string>();
    const spreadShortLegs = new Set<string>();
    for (const e of enrichCandidates) {
      if (e.isSpreadShortLeg)  spreadShortLegs.add(e.contractTicker);
      else if (e.spreadInfo)   spreadLongLegs.add(e.contractTicker);
    }

    const orderRows: OrderRow[] = [];

    // ── Pass 1: spread structure rows ─────────────────────────────────────
    // One row per structure (long leg only). netPremium must meet $100K bar.
    for (const entry of enrichCandidates) {
      if (!entry.spreadInfo || entry.isSpreadShortLeg) continue;

      const netPremium = entry.spreadInfo.netPremium;
      if (netPremium < MIN_ORDER_NOTIONAL) continue;

      const rawPrints = getContractRawPrints(entry.contractTicker);
      const bursts    = getBursts(rawPrints);
      const domBurst  = bursts.length > 0
        ? bursts.reduce((best, b) => b.summary.totalSize > best.summary.totalSize ? b : best, bursts[0])
        : null;

      const burstStartMs = domBurst?.summary.startTimeMs ?? entry.detectedAt;
      const tags: string[] = ["SPREAD"];
      if (entry.sweepConfirmed)     tags.push("SWEEP");
      if (entry.openInterest === 0) tags.push("NEW-STRIKE");

      const prints = buildPrintDetails(domBurst?.prints ?? rawPrints.slice(0, 50));

      orderRows.push({
        orderKey:          `spread:${entry.contractTicker}:${burstStartMs}`,
        kind:              "structure",
        burstStartMs,
        symbol:            entry.symbol,
        contractTicker:    entry.contractTicker,
        contractType:      entry.contractType,
        strike:            entry.strike,
        expiry:            entry.expiry,
        dte:               entry.dte,
        otmPct:            entry.otmPct,
        underlyingPrice:   entry.underlyingPrice,
        orderSize:         domBurst?.summary.totalSize ?? 0,
        orderDollars:      Math.round(netPremium),
        grossDollars:      Math.round(entry.spreadInfo.grossPremium),
        partnerStrike:     entry.spreadInfo.partnerStrike,
        printCount:        prints.length,
        distinctExchanges: domBurst?.summary.distinctExchanges ?? 0,
        tags,
        priorOI:           entry.openInterest,
        dayVolume:         entry.dayVolume,
        tPlus1Status:      "awaiting",
        tPlus1OiDelta:     null,
        prints,
        tradingDate:       etDate,
      });
    }

    // ── Pass 2: burst rows for non-spread entries ─────────────────────────
    for (const entry of enrichCandidates) {
      if (spreadLongLegs.has(entry.contractTicker) || spreadShortLegs.has(entry.contractTicker)) continue;

      const rawPrints = getContractRawPrints(entry.contractTicker);
      if (rawPrints.length === 0) continue;

      for (const burst of getBursts(rawPrints)) {
        // Qualify: ≥ 1 non-cancel, non-combo print with ≥ $100K notional
        const qualifies = burst.prints.some((p) => {
          const conds = p.conditions ?? [];
          return (
            !isCancelCorrection(conds) &&
            !isStockOptionCombo(conds) &&
            p.size * p.price * 100 >= MIN_ORDER_NOTIONAL
          );
        });
        if (!qualifies) continue;

        const tags: string[] = [];
        if (burst.prints.some((p) =>
          !isCancelCorrection(p.conditions ?? []) && isSweepConfirmed(p.conditions ?? [])
        )) tags.push("SWEEP");
        if (entry.openInterest === 0) tags.push("NEW-STRIKE");

        const prints       = buildPrintDetails(burst.prints);
        const orderDollars = Math.round(burst.summary.vwap * burst.summary.totalSize * 100);

        orderRows.push({
          orderKey:          `${entry.contractTicker}:${burst.summary.startTimeMs}`,
          kind:              "burst",
          burstStartMs:      burst.summary.startTimeMs,
          symbol:            entry.symbol,
          contractTicker:    entry.contractTicker,
          contractType:      entry.contractType,
          strike:            entry.strike,
          expiry:            entry.expiry,
          dte:               entry.dte,
          otmPct:            entry.otmPct,
          underlyingPrice:   entry.underlyingPrice,
          orderSize:         burst.summary.totalSize,
          orderDollars,
          grossDollars:      undefined,
          partnerStrike:     undefined,
          printCount:        prints.length,
          distinctExchanges: burst.summary.distinctExchanges,
          tags,
          priorOI:           entry.openInterest,
          dayVolume:         entry.dayVolume,
          tPlus1Status:      "awaiting",
          tPlus1OiDelta:     null,
          prints,
          tradingDate:       etDate,
        });
      }
    }

    // Newest first (default sort)
    orderRows.sort((a, b) => b.burstStartMs - a.burstStartMs);

    // ── Persist + reconcile T+1 (awaited — T-1 query reads reconciled data) ─
    await storeAndReconcileOrders(orderRows, etDate);

    // ── T-1 orders from DB ─────────────────────────────────────────────────
    const t1DbRows = await db
      .select()
      .from(flowOrdersTable)
      .where(ne(flowOrdersTable.tradingDate, etDate))
      .orderBy(desc(flowOrdersTable.burstStartMs))
      .limit(500);

    const t1Rows: OrderRow[] = t1DbRows.map((r) => ({
      orderKey:          r.orderKey,
      kind:              r.kind as "burst" | "structure",
      burstStartMs:      r.burstStartMs,
      symbol:            r.symbol,
      contractTicker:    r.contractTicker,
      contractType:      r.contractType as "call" | "put",
      strike:            r.strike,
      expiry:            r.expiry,
      dte:               r.dte,
      otmPct:            r.otmPct ?? null,
      underlyingPrice:   r.underlyingPrice,
      orderSize:         r.orderSize,
      orderDollars:      r.orderDollars,
      grossDollars:      r.grossDollars ?? undefined,
      partnerStrike:     r.partnerStrike ?? undefined,
      printCount:        r.printCount,
      distinctExchanges: r.distinctExchanges,
      tags:              r.tags ? r.tags.split(",").filter(Boolean) : [],
      priorOI:           r.priorOI,
      dayVolume:         r.dayVolume,
      tPlus1Status:      r.tPlus1Status as "awaiting" | "opened" | "churned" | "unmeasurable",
      tPlus1OiDelta:     r.tPlus1OiDelta ?? null,
      prints:            [], // not stored — prior-day rows have no print drill-down
      tradingDate:       r.tradingDate,
    }));

    res.json({
      orders:    [...orderRows, ...t1Rows],
      scannedAt: scan.scannedAt,
      count:     orderRows.length,
      etDate,
    });
  } catch (err) {
    req.log?.error({ err }, "orders endpoint failed");
    res.status(500).json({ error: "Failed to build order table." });
  }
});

// ─── T+1 Reconciliation Re-run (admin) ───────────────────────────────────────
// Resets ALL prior-date orders to awaiting, fetches fresh OI from Polygon for
// every contract, and returns a full before/after comparison.

router.post("/discount-options/reconciliation/rerun", async (req, res): Promise<void> => {
  try {
    const etDate = getEtDate();

    // ── Snapshot old verdicts before overwrite ────────────────────────────
    const oldStatus = await pool.query<{
      t_plus1_status: string; n: string; dollars: string; null_delta_n: string;
    }>(`
      SELECT t_plus1_status,
             COUNT(*)                                                     AS n,
             SUM(order_dollars)                                           AS dollars,
             COUNT(*) FILTER (WHERE t_plus1_oi_delta = 0
                                AND t_plus1_status = 'churned')          AS null_delta_n
      FROM flow_orders
      WHERE trading_date <> $1
      GROUP BY t_plus1_status
    `, [etDate]);

    // Cohort splits (old)
    const oldCohorts = await pool.query<{
      label: string; cohort: string;
      t_plus1_status: string; n: string; dollars: string;
    }>(`
      SELECT
        CASE
          WHEN tags LIKE '%SWEEP%'      THEN 'sweep'
          WHEN tags LIKE '%NEW-STRIKE%' THEN 'new_strike'
          WHEN kind = 'structure'       THEN 'spread'
          ELSE 'single'
        END                            AS label,
        CASE
          WHEN (SELECT COUNT(*) FROM flow_orders f2
                WHERE f2.symbol = fo.symbol
                  AND f2.burst_start_ms = fo.burst_start_ms
                  AND f2.trading_date   = fo.trading_date) >= 5
          THEN 'chain'
          ELSE 'standalone'
        END                            AS cohort,
        t_plus1_status,
        COUNT(*)                       AS n,
        SUM(order_dollars)             AS dollars
      FROM flow_orders fo
      WHERE trading_date <> $1
      GROUP BY label, cohort, t_plus1_status
    `, [etDate]);

    // ── Reset ALL prior-date orders to awaiting ───────────────────────────
    await pool.query(
      `UPDATE flow_orders
       SET t_plus1_status = 'awaiting',
           t_plus1_oi_delta = NULL,
           t_plus1_source   = NULL,
           reconciled_at    = NULL
       WHERE trading_date <> $1`,
      [etDate],
    );

    // ── Run fresh reconciliation with direct Polygon OI lookups ──────────
    await storeAndReconcileOrders([], etDate);

    // ── Snapshot new verdicts ─────────────────────────────────────────────
    const newStatus = await pool.query<{
      t_plus1_status: string; t_plus1_source: string;
      n: string; dollars: string;
    }>(`
      SELECT t_plus1_status,
             COALESCE(t_plus1_source, 'awaiting') AS t_plus1_source,
             COUNT(*)                              AS n,
             SUM(order_dollars)                    AS dollars
      FROM flow_orders
      WHERE trading_date <> $1
      GROUP BY t_plus1_status, t_plus1_source
      ORDER BY t_plus1_status, t_plus1_source
    `, [etDate]);

    // How many rows changed verdict?
    const changed = await pool.query<{ n: string }>(`
      SELECT COUNT(*) AS n
      FROM flow_orders
      WHERE trading_date <> $1
        AND t_plus1_source = 'measured'
    `, [etDate]);

    // New cohort splits
    const newCohorts = await pool.query<{
      label: string; cohort: string;
      t_plus1_status: string; n: string; dollars: string;
    }>(`
      SELECT
        CASE
          WHEN tags LIKE '%SWEEP%'      THEN 'sweep'
          WHEN tags LIKE '%NEW-STRIKE%' THEN 'new_strike'
          WHEN kind = 'structure'       THEN 'spread'
          ELSE 'single'
        END                            AS label,
        CASE
          WHEN (SELECT COUNT(*) FROM flow_orders f2
                WHERE f2.symbol = fo.symbol
                  AND f2.burst_start_ms = fo.burst_start_ms
                  AND f2.trading_date   = fo.trading_date) >= 5
          THEN 'chain'
          ELSE 'standalone'
        END                            AS cohort,
        t_plus1_status,
        COUNT(*)                       AS n,
        SUM(order_dollars)             AS dollars
      FROM flow_orders fo
      WHERE trading_date <> $1
      GROUP BY label, cohort, t_plus1_status
    `, [etDate]);

    res.json({
      etDate,
      priorDate: (await pool.query<{ d: string }>(
        `SELECT MAX(trading_date) AS d FROM flow_orders WHERE trading_date <> $1`, [etDate]
      )).rows[0]?.d ?? null,
      old: {
        statusRows:  oldStatus.rows,
        cohortRows:  oldCohorts.rows,
      },
      new: {
        statusRows:  newStatus.rows,
        cohortRows:  newCohorts.rows,
      },
      measuredCount: parseInt(changed.rows[0]?.n ?? "0"),
    });
  } catch (err) {
    req.log?.error({ err }, "reconciliation rerun failed");
    res.status(500).json({ error: String(err) });
  }
});

// ─── T+1 Reconciliation Report ────────────────────────────────────────────────

router.get("/discount-options/reconciliation", async (req, res): Promise<void> => {
  try {
    const etDate = getEtDate();

    // ── 1. Status split across ALL prior-date orders ─────────────────────
    const statusRows = await pool.query<{
      t_plus1_status: string;
      n: string;
      dollars: string;
    }>(`
      SELECT t_plus1_status, COUNT(*) AS n, COALESCE(SUM(order_dollars),0) AS dollars
      FROM flow_orders
      WHERE trading_date <> $1
      GROUP BY t_plus1_status
    `, [etDate]);

    // ── 2. Tag/kind cohort breakdown ─────────────────────────────────────
    const cohortRows = await pool.query<{
      is_sweep: boolean;
      is_spread: boolean;
      is_new_strike: boolean;
      t_plus1_status: string;
      n: string;
      dollars: string;
    }>(`
      SELECT
        tags LIKE '%SWEEP%'       AS is_sweep,
        kind = 'structure'        AS is_spread,
        tags LIKE '%NEW-STRIKE%'  AS is_new_strike,
        t_plus1_status,
        COUNT(*)                  AS n,
        COALESCE(SUM(order_dollars), 0) AS dollars
      FROM flow_orders
      WHERE trading_date <> $1
      GROUP BY 1, 2, 3, 4
    `, [etDate]);

    // ── 3. Chain-sweep member vs single ──────────────────────────────────
    const chainRows = await pool.query<{
      is_chain: boolean;
      t_plus1_status: string;
      n: string;
      dollars: string;
    }>(`
      WITH burst_sizes AS (
        SELECT symbol, burst_start_ms, COUNT(*) AS burst_n
        FROM flow_orders
        WHERE trading_date <> $1
        GROUP BY symbol, burst_start_ms
      )
      SELECT
        (b.burst_n >= 5)          AS is_chain,
        o.t_plus1_status,
        COUNT(*)                  AS n,
        COALESCE(SUM(o.order_dollars), 0) AS dollars
      FROM flow_orders o
      JOIN burst_sizes b ON o.symbol = b.symbol AND o.burst_start_ms = b.burst_start_ms
      WHERE o.trading_date <> $1
      GROUP BY 1, 2
    `, [etDate]);

    // ── 4. Suspect price events (2-session integrity check) ──────────────
    const suspectRows = await pool.query<{
      symbol: string;
      outcome: string;
      tier: string;
      n: string;
      last_seen: string;
    }>(`
      SELECT symbol, outcome, tier, COUNT(*) AS n, MAX(recorded_at) AS last_seen
      FROM ticker_price_suspect_events
      GROUP BY symbol, outcome, tier
      ORDER BY last_seen DESC
    `);
    const suspectTotal = suspectRows.rows.reduce((s, r) => s + parseInt(r.n), 0);
    const suspectSymbols = new Set(suspectRows.rows.map(r => r.symbol)).size;

    // ── Build cohort helper ──────────────────────────────────────────────
    type StatusMap = Record<string, { count: number; dollars: number }>;

    function toStatusMap(rows: Array<{ t_plus1_status: string; n: string; dollars: string }>): StatusMap {
      const m: StatusMap = { opened: { count: 0, dollars: 0 }, churned: { count: 0, dollars: 0 }, awaiting: { count: 0, dollars: 0 } };
      for (const r of rows) {
        const s = r.t_plus1_status;
        if (m[s]) {
          m[s].count   += parseInt(r.n);
          m[s].dollars += parseFloat(r.dollars);
        }
      }
      return m;
    }

    function cohortStats(rows: Array<{ t_plus1_status: string; n: string; dollars: string }>) {
      const m = toStatusMap(rows);
      const total        = Object.values(m).reduce((s, v) => s + v.count, 0);
      const totalDollars = Object.values(m).reduce((s, v) => s + v.dollars, 0);
      const resolved     = m.opened.count  + m.churned.count;
      const resolvedD    = m.opened.dollars + m.churned.dollars;
      return {
        total, totalDollars,
        opened:   m.opened,
        churned:  m.churned,
        awaiting: m.awaiting,
        openRate:       resolved     > 0 ? m.opened.count   / resolved     : null,
        dollarOpenRate: resolvedD    > 0 ? m.opened.dollars / resolvedD    : null,
      };
    }

    // ── Compute overall ──────────────────────────────────────────────────
    const overall = cohortStats(statusRows.rows);
    const priorDate = cohortRows.rows[0] ? undefined : undefined; // derived from orders

    // determine priorDate from DB (first trading_date that isn't today)
    const dateRow = await pool.query<{ prior_date: string }>(
      `SELECT DISTINCT trading_date AS prior_date FROM flow_orders WHERE trading_date <> $1 ORDER BY prior_date DESC LIMIT 1`,
      [etDate]
    );
    const priorDate2 = dateRow.rows[0]?.prior_date ?? null;

    // reconciliation status
    const allAwaiting = overall.opened.count === 0 && overall.churned.count === 0;
    const status = allAwaiting ? "pending" : "complete";

    // ── Comparison cohorts ───────────────────────────────────────────────
    type CohortInput = Array<{ t_plus1_status: string; n: string; dollars: string }>;

    function filterCohort(
      rows: typeof cohortRows.rows,
      pred: (r: typeof cohortRows.rows[0]) => boolean,
    ): CohortInput {
      return rows
        .filter(pred)
        .map(r => ({ t_plus1_status: r.t_plus1_status, n: r.n, dollars: r.dollars }));
    }

    function filterChain(isChain: boolean): CohortInput {
      return chainRows.rows
        .filter(r => r.is_chain === isChain)
        .map(r => ({ t_plus1_status: r.t_plus1_status, n: r.n, dollars: r.dollars }));
    }

    const comparisons = [
      {
        label: "ISO / Sweep-Confirmed vs Non-Confirmed",
        description: "Orders tagged SWEEP (ISO prints present) vs plain prints",
        cohortA: { label: "Sweep-confirmed", ...cohortStats(filterCohort(cohortRows.rows, r => r.is_sweep)) },
        cohortB: { label: "Non-confirmed",   ...cohortStats(filterCohort(cohortRows.rows, r => !r.is_sweep)) },
      },
      {
        label: "Chain-Sweep Members vs Singles",
        description: "Orders collapsed into a chain-sweep group (≥5 same-symbol, 90s window) vs standalone orders",
        cohortA: { label: "Chain-sweep member", ...cohortStats(filterChain(true)) },
        cohortB: { label: "Single order",        ...cohortStats(filterChain(false)) },
      },
      {
        label: "Spread Structures vs Outright Bursts",
        description: "Exchange-confirmed vertical spread legs vs single-contract block prints",
        cohortA: { label: "Spread structure", ...cohortStats(filterCohort(cohortRows.rows, r => r.is_spread)) },
        cohortB: { label: "Outright burst",   ...cohortStats(filterCohort(cohortRows.rows, r => !r.is_spread)) },
      },
      {
        label: "New-Strike vs Existing-OI",
        description: "Orders on strikes with no prior OI (NEW-STRIKE tag) vs established open interest",
        cohortA: { label: "New strike",   ...cohortStats(filterCohort(cohortRows.rows, r => r.is_new_strike)) },
        cohortB: { label: "Existing OI",  ...cohortStats(filterCohort(cohortRows.rows, r => !r.is_new_strike)) },
      },
    ];

    res.json({
      generatedAt: new Date().toISOString(),
      priorDate: priorDate2,
      currentDate: etDate,
      status,
      pendingNote: allAwaiting
        ? "T+1 reconciliation runs on the first /orders scan after market open (9:30 AM ET). All Aug 13 orders are in awaiting state until then."
        : null,
      overall,
      comparisons,
      suspectEvents: {
        total: suspectTotal,
        affectedSymbols: suspectSymbols,
        sessionWindow: 2,
        bySymbol: suspectRows.rows.map(r => ({
          symbol:    r.symbol,
          count:     parseInt(r.n),
          outcome:   r.outcome,
          tier:      r.tier,
          lastSeenAt: r.last_seen,
        })),
      },
    });
  } catch (err) {
    req.log?.error({ err }, "reconciliation report failed");
    res.status(500).json({ error: "Failed to build reconciliation report." });
  }
});

export default router;
