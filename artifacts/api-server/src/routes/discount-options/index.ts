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
  type FlowEntry,
  type BurstSummary,
  type PrintStats,
  type TickerCoverage,
} from "../../lib/options-flow-scanner";
import { getConditionTelemetry } from "../../lib/condition-telemetry";
import { getEtDate } from "../../lib/et-date";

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
  convictionScore: number;        // 0–100
  convictionLabel: string;        // Low | Moderate | Strong | Extreme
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
}

// ─── Flow Intensity Score ──────────────────────────────────────────────────
//
// Measures activity concentration in a directional options flow cluster, 0–100.
//
// IMPORTANT SCOPE LIMITATION: This score measures premium concentration and
// sweep breadth. It does NOT classify individual trades as buyer- or
// seller-initiated (aggressor side). Heavy put premium could be puts bought
// (bearish) or puts sold (bullish — cash-secured puts, put credit spreads).
// Aggressor-side classification requires tick-level trade data and is a
// future-state item. Until then, interpret high scores as "unusual concentrated
// activity in this direction," not as confirmed directional conviction.
//
// ── MULTIPLIER: baseline-subtracted Gaussian hump ─────────────────────────
//
//   Step 1 — trading-day DTE:
//     DTE from date subtraction is calendar days. √252 is a trading-day
//     denominator. Mixed conventions understate effectiveOtmATR by ~15–20%
//     at multi-week expiries.
//       tradingDTE = max(1, round(calendarDTE × 252/365))
//
//   Step 2 — effectiveOtmATR per contract:
//     dailyMove    = iv / √252
//     otmATR       = (otmPct/100) / dailyMove
//     effectiveOtmATR = otmATR / √tradingDTE
//
//     NOTE: per-contract IV is used here (not avgIv). Using avgIv would
//     reimport the vol-skew bias because the dominant cluster in a strong
//     signal IS the swept OTM strikes — their premium dominates the weighting,
//     so avgIv converges to the OTM strikes' own IV. Session B will switch to
//     per-expiry ATM IV (the contract with strike closest to underlyingPrice)
//     once the bi-directional scan guarantees that contract is always present.
//
//   Step 3 — hump shape:
//     g(x)  = exp(−((x − 1.5)² / 2.88))    [μ=1.5, σ=1.2]
//     G0    = g(0) = 0.4578
//     f(x)  = 1.0 + 0.92 × (g(x) − G0)
//     ITM   = max(0.2, 1 − |effectiveOtmATR| × 0.1)
//
//     Key values (verified):
//       f(0.0) = 1.00  ATM — continuous with ITM boundary, no boost
//       f(1.5) = 1.50  peak — informed 1–2 ATR OTM sweep zone
//       f(3.0) = 1.00  back to baseline
//       f(5.0) = 0.59  lottery/tail-hedge zone — penalized below baseline
//
//     WHY hump: informed traders concentrate in 1–2 effective ATRs OTM where
//     delta is meaningful and the move is reachable. Very deep OTM short-dated
//     flow is disproportionately tail hedges, event punts, and retail lottery
//     tickets — a linear ramp that rewards unreachable strikes inverts the signal.
//
// ── BASE SCORE: signal quality ─────────────────────────────────────────────
//   skew     min(premiumRatio / 10, 1)   2:1→0.20 | 5:1→0.50 | 10:1+→1.00
//   breadth  min(sweepCount / 20, 1)     2→0.10   | 10→0.50  | 20+→1.00
//   baseScore = (skew + breadth) / 2
//
//   breadth measures chain-width of the position, not number of independent
//   participants — one desk sweeping adjacent strikes counts as many breadth
//   units. The intent is to distinguish single-strike prints from chain-wide
//   sweeps, not to infer participant count.
//
// ── SCALE GATE: dollar-conviction multiplier ───────────────────────────────
//   scaleMult = clamp((log10(P) − 4.3) / 1.7, 0, 1.0)
//   $20K→0.00 | $200K→0.40 | $1M→1.00 (exactly) | $10M+→1.00
//
//   Gate ensures tiny-premium signals can't score Extreme regardless of
//   structural perfection. Dollar conviction is logarithmic.
//
// ── NORMALIZATION ──────────────────────────────────────────────────────────
//   theoreticalMax = 1.0 × 1.50 × 1.0 = 1.50
//   score = round(clamp(product / 1.50, 0, 1) × 100)
//
//   Label semantics:
//     Extreme (80–100): full quality + full scale + aggression in 1–2.5 ATR zone
//     Strong  (60–79):  full quality + full scale at ATM (≈ 67), or high quality
//                       + moderate scale + some aggression
//     Moderate (40–59): partial components, real but not conclusive
//     Low (0–39):       noise, hedges, thin premium

function computeConvictionScore(
  dominantPremium: number,
  premiumRatio: number,
  sweepCount: number,
  dte: number,
  contracts: FlowEntry[],
): { score: number; label: string } {
  // ── Trading-day DTE conversion ─────────────────────────────────────────
  const tradingDte = Math.max(1, Math.round(dte * 252 / 365));
  const dteFactor  = Math.sqrt(252 / tradingDte);

  // ── Premium-weighted effectiveOtmATR across dominant contracts ─────────
  let totalPrem    = 0;
  let wtdEffOtmATR = 0;

  for (const c of contracts) {
    const w  = c.approxPremium;
    const iv = (c.iv !== null && c.iv > 0) ? c.iv : 0.30;
    if (c.otmPct !== null) {
      const effOtm = (c.otmPct / 100) * dteFactor / iv;
      wtdEffOtmATR += w * effOtm;
    }
    totalPrem += w;
  }

  const effectiveOtmATR = totalPrem > 0 ? wtdEffOtmATR / totalPrem : 0;

  // ── Hump multiplier ────────────────────────────────────────────────────
  const G0 = Math.exp(-(1.5 ** 2) / 2.88); // g(0) = 0.4578 — subtract to force f(0)=1.0
  let multiplier: number;
  if (effectiveOtmATR >= 0) {
    const gx  = Math.exp(-((effectiveOtmATR - 1.5) ** 2) / 2.88);
    multiplier = 1.0 + 0.92 * (gx - G0);   // range ≈ 0.58–1.50, no hard cap needed
  } else {
    multiplier = Math.max(0.2, 1 - Math.abs(effectiveOtmATR) * 0.1); // ITM floor 0.2
  }

  // ── Base score ─────────────────────────────────────────────────────────
  const skew      = Math.min(premiumRatio / 10, 1);
  const breadth   = Math.min(sweepCount / 20, 1);
  const baseScore = (skew + breadth) / 2;

  // ── Scale gate ─────────────────────────────────────────────────────────
  const rawScale  = (Math.log10(Math.max(dominantPremium, 1)) - 4.3) / 1.7;
  const scaleMult = Math.max(0, Math.min(rawScale, 1));

  // ── Score: normalized by theoretical max of 1.50 ──────────────────────
  const THEORETICAL_MAX = 1.50;
  const raw   = baseScore * multiplier * scaleMult;
  const score = Math.round(Math.max(0, Math.min(raw / THEORETICAL_MAX, 1)) * 100);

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

  // ── Pre-filter: detect reverse-split contamination ────────────────────────
  //
  // After a reverse split, old contracts carry the pre-split underlying price
  // while new contracts carry the post-split price. If an (symbol, expiry)
  // bucket contains contracts priced in two different units, the premium totals
  // are incommensurable — a 99:1 ratio between pre-split puts and post-split
  // calls means nothing. Identify contaminated expiries from ALL raw flows
  // (before the OI gate removes new-strike contracts and makes the split
  // invisible) and exclude them from signal computation entirely.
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

  const candidates = allFlows.filter(
    (f) =>
      f.dte > 0 &&
      f.dte <= 30 &&
      f.openInterest >= 10 &&
      (f.otmPct === null || f.otmPct >= -MAX_ITM_PCT) &&
      !splitContaminated.has(`${f.symbol}|${f.expiry}`)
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
  //   1. Dominant direction has ≥ 2 distinct contracts with spikeRatio ≥ 1.0
  //      spikeRatio < 1.0 means today's volume is LESS than existing OI —
  //      the contract is quieter than normal, the opposite of unusual activity.
  //      These are closing/rolling trades and must not count as "sweeps."
  //   2. Dominant side premium (from spike-qualified contracts) ≥ 2× ALL
  //      opposing premium. Opposing side counts everything regardless of spike —
  //      any opposing activity (including closes) reduces dominant conviction.
  const signals: FlowSignal[] = [];
  for (const [expiryKey, data] of byExpiry) {
    const parts  = expiryKey.split("|");
    const symbol = parts[0];
    const expiry = parts[1];
    const { calls, puts, underlyingPrice, dte } = data;

    // Apply spikeRatio ≥ 1.0 gate to both sides for dominant qualification.
    // OI=0 contracts have spikeRatio=999 and always pass — they are new strikes
    // by definition, though note opening a new strike does not indicate direction
    // (a fund writing puts on a new strike also shows OI=0, spikeRatio=999).
    const callsQ = calls.contracts.filter(c => c.spikeRatio >= 1.0);
    const putsQ  = puts.contracts.filter(c => c.spikeRatio >= 1.0);
    const callsQPremium = callsQ.reduce((s, c) => s + c.approxPremium, 0);
    const putsQPremium  = putsQ.reduce((s, c) => s + c.approxPremium, 0);

    let direction: "call" | "put" | null = null;
    let dominantPremium = 0;
    let opposingPremium = 0;
    let dominantContracts: FlowEntry[] = [];

    if (callsQ.length >= 2 && callsQPremium >= puts.premium * 2) {
      direction         = "call";
      dominantPremium   = callsQPremium;
      opposingPremium   = puts.premium;   // ALL puts, regardless of spike
      dominantContracts = callsQ;
    } else if (putsQ.length >= 2 && putsQPremium >= calls.premium * 2) {
      direction         = "put";
      dominantPremium   = putsQPremium;
      opposingPremium   = calls.premium;  // ALL calls, regardless of spike
      dominantContracts = putsQ;
    }
    if (!direction) continue;

    // ── Underlying-price consistency guard ────────────────────────────────
    // When a ticker has undergone a reverse split, old contracts carry the
    // pre-split underlying price while new contracts carry the post-split
    // price. A (symbol, expiry) bucket that mixes both will show nonsensical
    // ratios (pre-split puts vs. post-split calls can never compete fairly)
    // and the resulting signal is misleading. Suppress any expiry where the
    // underlying prices across all contracts span more than 20%.
    {
      const allPrices = [...calls.contracts, ...puts.contracts]
        .map(c => c.underlyingPrice)
        .filter(p => p > 0);
      if (allPrices.length > 0) {
        const pMin = Math.min(...allPrices);
        const pMax = Math.max(...allPrices);
        if (pMax / pMin > 1.20) continue; // split-contaminated — skip
      }
    }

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
      // Populated after enrichment — defaults here, overwritten in the signals handler
      firstSweepStartMs: 0,
      sinceSource: "inferred",
      isRetailDistributed: false,
      blockPrintDollars: 0,
      blockVolumeDollars: 0,
      blockPct: 0,
      originDayISO: null,
      chainTruncated: false,
    });
  }

  // Sort by conviction score descending — higher conviction first.
  return signals.sort((a, b) => b.convictionScore - a.convictionScore);
}

// ─── GET /discount-options/signals ────────────────────────────────────────

router.get("/discount-options/signals", async (req, res): Promise<void> => {
  try {
    const scan    = await getFlowScan({ forceRefresh: false });
    const signals = computeSignals(scan.flows);

    // ET trading date — must match what enrichWithTrades uses for its cache key.
    // Do NOT use UTC date: at e.g. 11 PM UTC the server's date has rolled but
    // the US trading session is still the same ET day.
    const todayISO = getEtDate();
    const dominantEntries = signals.flatMap((s) => s.contracts);

    // ── Step 1: inferred fallback — sets detectedAt on every entry ────────
    // Must run first so detectedAt is always populated before enrichWithTrades
    // runs (it reads detectedAt as the comparison / fallback value).
    await enrichWithFirstSpikeDate(dominantEntries, todayISO);

    // ── Step 2: trades-based sweep timing — primary "Since" source ────────
    // Mutates entries to add sweepStartMs, sinceSource, dominantBurst,
    // printStats, isRetailDistributed, blockVolumeDollars, originDayISO.
    // Falls back gracefully — sinceSource="inferred" when trades return empty.
    await enrichWithTrades(dominantEntries, todayISO);

    // ── Step 3: roll up to signal level ───────────────────────────────────
    for (const signal of signals) {
      const contracts = signal.contracts;

      // firstSweepStartMs = earliest today's sweep start across dominant contracts.
      // Prefer sweepStartMs (today's prints) when available; fall back to detectedAt.
      let earliest = 0;
      for (const c of contracts) {
        const t = c.sweepStartMs ?? (c.sinceSource === "inferred" ? c.detectedAt : 0);
        if (t > 0 && (earliest === 0 || t < earliest)) earliest = t;
      }
      signal.firstSweepStartMs = earliest;

      // sinceSource: "prints" if all contracts have real trade data,
      // "inferred" if none do, "mixed" if some do and some don't.
      const printCount   = contracts.filter((c) => c.sinceSource === "prints").length;
      signal.sinceSource =
        printCount === contracts.length ? "prints" :
        printCount === 0                ? "inferred" :
                                          "mixed";

      // isRetailDistributed: premium-weighted (Finding 7c).
      // A single retail-print $40K contract in a $2M institutional signal must
      // NOT flag the whole signal as retail-distributed — that hides real conviction.
      const retailPremium = contracts
        .filter((c) => c.isRetailDistributed)
        .reduce((sum, c) => sum + c.approxPremium, 0);
      signal.isRetailDistributed = retailPremium > signal.dominantPremium * 0.5;

      // blockPrintDollars = single largest print dollar value (for "biggest one" display)
      signal.blockPrintDollars = contracts.reduce(
        (max, c) => Math.max(max, c.blockPrintDollars ?? 0),
        0,
      );
      // blockVolumeDollars = SUM of all ≥100-lot print dollars across ALL dominant contracts.
      signal.blockVolumeDollars = contracts.reduce(
        (sum, c) => sum + (c.blockVolumeDollars ?? 0),
        0,
      );
      // blockPct = total institutional print volume as % of signal premium.
      // Clamped at 100: numerator uses actual print prices, denominator uses VWAP ×
      // dayVolume. When institutions printed above session VWAP, blockVolumeDollars
      // legitimately exceeds dominantPremium — this is not a bug, just a price-basis
      // difference. Clamp for display; raw values are still stored for other uses.
      signal.blockPct = signal.dominantPremium > 0
        ? Math.min(100, Math.round((signal.blockVolumeDollars / signal.dominantPremium) * 1_000) / 10)
        : 0;

      // originDayISO = earliest peak-volume date across dominant contracts
      // (when the position was originally built — may be weeks before today).
      // Null when no qualifying historical bar was found.
      const originDates = contracts
        .map((c) => c.originDayISO)
        .filter((d): d is string => !!d)
        .sort();
      signal.originDayISO = originDates[0] ?? null;

      // chainTruncated = true if ANY dominant contract came from a ticker that
      // hit the page cap on ≥1 scan side. Signals the v2 relSize component
      // (chainOpenValue) is incomplete for this signal.
      signal.chainTruncated = contracts.some((c) => c.chainTruncated === true);
    }
    // ─────────────────────────────────────────────────────────────────────

    // Include per-ticker chain coverage for the acceptance test and for v2
    // relSize calibration. Callers can inspect hitPageLimit for any ticker.
    res.json({
      signals,
      scannedAt: scan.scannedAt,
      count: signals.length,
      coverage: scan.perTickerCoverage,
    });
  } catch (err) {
    req.log?.error({ err }, "signals computation failed");
    res.status(500).json({ error: "Failed to compute signals." });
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

export default router;
