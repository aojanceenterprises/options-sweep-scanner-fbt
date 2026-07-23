/**
 * Discount Hunter Formula — Learning Engine
 *
 * Runs after every scan cycle and does two things:
 *
 *  1. MINE PATTERNS — slice all resolved setups by tier, conviction band,
 *     discount depth, and ticker. Store win rates, avg returns, milestone
 *     hit rates for each slice. This is the "what actually works" data.
 *
 *  2. CALIBRATE WEIGHTS — compute the correlation of each of the four
 *     conviction components (drop magnitude, trend, vol/OI, strike proximity)
 *     with winning outcomes. Use Bayesian shrinkage so we don't over-fit on
 *     small samples — the formula drifts gradually toward what the data says,
 *     with full confidence only at 100+ tracked setups.
 *
 * The learned weights are saved to DB and loaded by the scanner at runtime,
 * so every new scan is scored by a formula tuned on your own trade history.
 * The more data accumulates, the sharper and more proprietary it becomes.
 */

import { randomUUID } from "crypto";
import { db, optionDiscountsTable, optionDiscountPatternsTable, optionDiscountWeightsTable } from "@workspace/db";
import { eq, and, isNotNull, desc } from "drizzle-orm";
import { logger } from "./logger";

// ── Base weights (the prior — what we start with before data) ─────────────────
export const BASE_WEIGHTS = {
  dropMagnitude:  35,
  trend:          25,
  volOi:          25,
  strikeProximity: 15,
} as const;

const TOTAL_BASE = Object.values(BASE_WEIGHTS).reduce((a, b) => a + b, 0); // 100

/** Minimum tracked setups before we attempt calibration. */
const MIN_CALIBRATION_SETUPS = 20;

/** How aggressively we drift from the prior. Higher = faster learning, more overfit risk. */
const LEARNING_RATE = 0.4;

/** Confidence ramp: full confidence at this many tracked setups. */
const FULL_CONFIDENCE_N = 100;

/** Multiplier clamp — prevent any single component from being zeroed or monopolizing. */
const MIN_MULTIPLIER = 0.4;
const MAX_MULTIPLIER = 2.5;

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PatternSlice {
  patternType: string;
  key: string;
  sampleSize: number;
  winRate: number;
  avgPeakReturn: number;
  t1HitRate: number;
  t2HitRate: number;
  t3HitRate: number;
}

export interface LearnedWeights {
  dropMagnitudeMultiplier:   number;
  trendMultiplier:           number;
  volOiMultiplier:           number;
  strikeProximityMultiplier: number;
  // Effective weights post-normalization (sum = 100)
  dropMagnitudeWeight:   number;
  trendWeight:           number;
  volOiWeight:           number;
  strikeProximityWeight: number;
  // Diagnostic
  dropLift:   number | null;
  trendLift:  number | null;
  volOiLift:  number | null;
  strikeLift: number | null;
  sampleSize: number;
  computedAt: string;
}

// ── Cached weights in memory so the scanner doesn't hit DB on every contract ──
let _cachedWeights: LearnedWeights | null = null;

export async function loadLearnedWeights(): Promise<LearnedWeights | null> {
  if (_cachedWeights) return _cachedWeights;
  try {
    const rows = await db
      .select()
      .from(optionDiscountWeightsTable)
      .orderBy(desc(optionDiscountWeightsTable.computedAt))
      .limit(1);
    if (rows.length === 0) return null;
    const r = rows[0]!;
    _cachedWeights = {
      dropMagnitudeMultiplier:   r.dropMagnitudeMultiplier,
      trendMultiplier:           r.trendMultiplier,
      volOiMultiplier:           r.volOiMultiplier,
      strikeProximityMultiplier: r.strikeProximityMultiplier,
      dropMagnitudeWeight:   r.dropMagnitudeWeight,
      trendWeight:           r.trendWeight,
      volOiWeight:           r.volOiWeight,
      strikeProximityWeight: r.strikeProximityWeight,
      dropLift:   r.dropLift ?? null,
      trendLift:  r.trendLift ?? null,
      volOiLift:  r.volOiLift ?? null,
      strikeLift: r.strikeLift ?? null,
      sampleSize: r.sampleSize,
      computedAt: r.computedAt.toISOString(),
    };
    return _cachedWeights;
  } catch (err) {
    logger.warn({ err }, "Pattern miner: failed to load learned weights");
    return null;
  }
}

export function invalidateWeightsCache(): void {
  _cachedWeights = null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function sliceStats(rows: Array<{ peakReturnPct: number | null; t1HitAt: Date | null; t2HitAt: Date | null; t3HitAt: Date | null }>) {
  const n    = rows.length;
  if (n === 0) return null;
  const wins = rows.filter((r) => (r.peakReturnPct ?? 0) > 0).length;
  const t1s  = rows.filter((r) => r.t1HitAt != null).length;
  const t2s  = rows.filter((r) => r.t2HitAt != null).length;
  const t3s  = rows.filter((r) => r.t3HitAt != null).length;
  const avg  = rows.reduce((s, r) => s + (r.peakReturnPct ?? 0), 0) / n;
  return {
    sampleSize:    n,
    winRate:       wins / n,
    avgPeakReturn: Math.round(avg * 10) / 10,
    t1HitRate:     t1s / n,
    t2HitRate:     t2s / n,
    t3HitRate:     t3s / n,
  };
}

// ── 1. Pattern Mining ─────────────────────────────────────────────────────────

async function minePatterns(
  tracked: Array<typeof optionDiscountsTable.$inferSelect>
): Promise<PatternSlice[]> {
  const slices: PatternSlice[] = [];

  // ── By tier ──────────────────────────────────────────────────────────────
  for (const tier of ["bounce", "swing", "position"] as const) {
    const group = tracked.filter((r) => r.tier === tier);
    const s = sliceStats(group);
    if (s && s.sampleSize >= 3) slices.push({ patternType: "by_tier", key: tier, ...s });
  }

  // ── By conviction band ───────────────────────────────────────────────────
  const bands: Array<{ key: string; min: number; max: number }> = [
    { key: "low",      min: 30, max: 44 },
    { key: "moderate", min: 45, max: 64 },
    { key: "high",     min: 65, max: 100 },
  ];
  for (const band of bands) {
    const group = tracked.filter(
      (r) => (r.convictionScore ?? 0) >= band.min && (r.convictionScore ?? 0) <= band.max
    );
    const s = sliceStats(group);
    if (s && s.sampleSize >= 3) slices.push({ patternType: "by_conviction_band", key: band.key, ...s });
  }

  // ── By discount depth ────────────────────────────────────────────────────
  const depthBands: Array<{ key: string; min: number; max: number }> = [
    { key: "40-49pct", min: 40, max: 49.9 },
    { key: "50-59pct", min: 50, max: 59.9 },
    { key: "60-74pct", min: 60, max: 74.9 },
    { key: "75pct+",   min: 75, max: 999  },
  ];
  for (const band of depthBands) {
    const group = tracked.filter(
      (r) => (r.discountPct ?? 0) >= band.min && (r.discountPct ?? 0) <= band.max
    );
    const s = sliceStats(group);
    if (s && s.sampleSize >= 3) slices.push({ patternType: "by_discount_depth", key: band.key, ...s });
  }

  // ── By ticker (min 5 resolved setups) ────────────────────────────────────
  const tickerMap = new Map<string, typeof tracked>();
  for (const r of tracked) {
    const arr = tickerMap.get(r.symbol) ?? [];
    arr.push(r);
    tickerMap.set(r.symbol, arr);
  }
  for (const [symbol, group] of tickerMap) {
    if (group.length < 5) continue;
    const s = sliceStats(group);
    if (s) slices.push({ patternType: "by_ticker", key: symbol, ...s });
  }

  // ── By underlying trend ──────────────────────────────────────────────────
  for (const trend of ["up", "flat", "down"] as const) {
    const group = tracked.filter((r) => r.underlyingTrend === trend);
    const s = sliceStats(group);
    if (s && s.sampleSize >= 3) slices.push({ patternType: "by_trend", key: trend, ...s });
  }

  // ── By day of week the setup triggered (#9) ────────────────────────────────
  // Mon-Fri bounce setups have different profiles: morning flushes often recover by EOD,
  // while late-week setups may need the weekend to resolve.
  const dayNames = ["monday", "tuesday", "wednesday", "thursday", "friday"];
  for (const [idx, dayName] of dayNames.entries()) {
    const group = tracked.filter((r) => {
      if (!r.triggerDate) return false;
      // triggerDate is YYYY-MM-DD; getDay() returns 0=Sun,1=Mon,...,5=Fri
      return new Date(r.triggerDate + "T12:00:00").getDay() === idx + 1;
    });
    const s = sliceStats(group);
    if (s && s.sampleSize >= 3) slices.push({ patternType: "by_day_of_week", key: dayName, ...s });
  }

  // ── By spikedown tier (separate from regular bounce) ─────────────────────
  for (const tier of ["spikedown"] as const) {
    const group = tracked.filter((r) => r.tier === tier);
    const s = sliceStats(group);
    if (s && s.sampleSize >= 3) slices.push({ patternType: "by_tier", key: tier, ...s });
  }

  return slices;
}

// ── 2. Weight Calibration ─────────────────────────────────────────────────────

function computeLift(
  highGroup: Array<{ peakReturnPct: number | null }>,
  lowGroup:  Array<{ peakReturnPct: number | null }>,
  overall:   { winRate: number }
): number | null {
  if (highGroup.length < 5 || lowGroup.length < 5) return null;
  const highWR = highGroup.filter((r) => (r.peakReturnPct ?? 0) > 0).length / highGroup.length;
  const lowWR  = lowGroup.filter( (r) => (r.peakReturnPct ?? 0) > 0).length / lowGroup.length;
  // Lift = how much BETTER does the high-component bucket perform?
  // Positive = component matters. Negative = component hurts (surprising but possible).
  return overall.winRate > 0 ? (highWR - lowWR) / overall.winRate : 0;
}

async function calibrateWeights(
  tracked: Array<typeof optionDiscountsTable.$inferSelect>
): Promise<{
  multipliers: { drop: number; trend: number; volOi: number; strike: number };
  lifts:       { drop: number | null; trend: number | null; volOi: number | null; strike: number | null };
}> {
  const n = tracked.length;
  const overallWins = tracked.filter((r) => (r.peakReturnPct ?? 0) > 0).length;
  const overallWR = n > 0 ? overallWins / n : 0;

  // Confidence ramps linearly from 0 → 1 between MIN_CALIBRATION_SETUPS and FULL_CONFIDENCE_N
  const confidence = Math.min(1, Math.max(0,
    (n - MIN_CALIBRATION_SETUPS) / (FULL_CONFIDENCE_N - MIN_CALIBRATION_SETUPS)
  ));

  // ── Drop magnitude lift ───────────────────────────────────────────────────
  // High drop ≥ 7% (corresponds to 22-35 pts); low drop < 7%
  const highDrop = tracked.filter((r) => Math.abs(r.underlyingDropPct ?? 0) >= 7);
  const lowDrop  = tracked.filter((r) => Math.abs(r.underlyingDropPct ?? 0) <  7);
  const dropLift = computeLift(highDrop, lowDrop, { winRate: overallWR });

  // ── Trend lift ────────────────────────────────────────────────────────────
  // "uptrend before drop" proxy: underlyingTrend = 'up' (5-day trend)
  const highTrend = tracked.filter((r) => r.underlyingTrend === "up");
  const lowTrend  = tracked.filter((r) => r.underlyingTrend !== "up");
  const trendLift = computeLift(highTrend, lowTrend, { winRate: overallWR });

  // ── Vol/OI lift ───────────────────────────────────────────────────────────
  // High vol/OI ≥ 0.7 (unusual call activity); low < 0.7
  const highVol = tracked.filter((r) => (r.volOiRatio ?? 0) >= 0.7);
  const lowVol  = tracked.filter((r) => (r.volOiRatio ?? 0) <  0.7);
  const volOiLift = computeLift(highVol, lowVol, { winRate: overallWR });

  // ── Strike proximity lift ─────────────────────────────────────────────────
  // Proxy from stored conviction score minus the other three components.
  // A setup with high overall conviction but low drop/trend/vol likely scored
  // high on strike proximity. Rough but reasonable.
  // Better approach: use convictionScore ≥ 70 as "high strike" proxy.
  // (Strike score alone maxes at 15, so high conviction tends to mean good overall setup)
  // We'll split on whether convictionScore is in the top 40% of all tracked setups.
  const scoresSorted = tracked.map((r) => r.convictionScore ?? 0).sort((a, b) => a - b);
  const p60 = scoresSorted[Math.floor(scoresSorted.length * 0.6)] ?? 60;
  const highStrike = tracked.filter((r) => (r.convictionScore ?? 0) >= p60);
  const lowStrike  = tracked.filter((r) => (r.convictionScore ?? 0) <  p60);
  const strikeLift = computeLift(highStrike, lowStrike, { winRate: overallWR });

  // ── Compute multipliers with Bayesian shrinkage ───────────────────────────
  // multiplier = 1 + confidence × lift × LEARNING_RATE
  // Clamped to [MIN_MULTIPLIER, MAX_MULTIPLIER]
  function toMultiplier(lift: number | null): number {
    if (lift == null) return 1;
    return Math.max(MIN_MULTIPLIER, Math.min(MAX_MULTIPLIER,
      1 + confidence * lift * LEARNING_RATE
    ));
  }

  return {
    multipliers: {
      drop:   toMultiplier(dropLift),
      trend:  toMultiplier(trendLift),
      volOi:  toMultiplier(volOiLift),
      strike: toMultiplier(strikeLift),
    },
    lifts: {
      drop:   dropLift,
      trend:  trendLift,
      volOi:  volOiLift,
      strike: strikeLift,
    },
  };
}

// ── 3. Normalize weights ───────────────────────────────────────────────────────

function normalizeWeights(multipliers: { drop: number; trend: number; volOi: number; strike: number }) {
  const scaled = {
    drop:   BASE_WEIGHTS.dropMagnitude  * multipliers.drop,
    trend:  BASE_WEIGHTS.trend          * multipliers.trend,
    volOi:  BASE_WEIGHTS.volOi          * multipliers.volOi,
    strike: BASE_WEIGHTS.strikeProximity * multipliers.strike,
  };
  const total = scaled.drop + scaled.trend + scaled.volOi + scaled.strike;
  const factor = TOTAL_BASE / total; // scale back to sum = 100
  return {
    dropMagnitudeWeight:   Math.round(scaled.drop   * factor * 10) / 10,
    trendWeight:           Math.round(scaled.trend  * factor * 10) / 10,
    volOiWeight:           Math.round(scaled.volOi  * factor * 10) / 10,
    strikeProximityWeight: Math.round(scaled.strike * factor * 10) / 10,
  };
}

// ── 4. Main Learning Cycle ────────────────────────────────────────────────────

export async function runLearningCycle(): Promise<void> {
  try {
    // Load all tracked (resolved) setups
    const tracked = await db
      .select()
      .from(optionDiscountsTable)
      .where(
        and(
          eq(optionDiscountsTable.isActive, false),
          isNotNull(optionDiscountsTable.peakReturnPct),
          isNotNull(optionDiscountsTable.triggerPrice),
        )
      );

    const n = tracked.length;
    logger.info({ n }, "Learning cycle: tracked setups available");

    if (n < 5) {
      logger.info("Learning cycle: not enough data yet, skipping");
      return;
    }

    const computedAt = new Date();

    // ── Mine patterns ──────────────────────────────────────────────────────
    const slices = await minePatterns(tracked);
    if (slices.length > 0) {
      await db.insert(optionDiscountPatternsTable).values(
        slices.map((s) => ({
          id:          randomUUID(),
          computedAt,
          patternType: s.patternType,
          key:         s.key,
          sampleSize:  s.sampleSize,
          winRate:     s.winRate,
          avgPeakReturn: s.avgPeakReturn,
          t1HitRate:   s.t1HitRate,
          t2HitRate:   s.t2HitRate,
          t3HitRate:   s.t3HitRate,
        }))
      );
      logger.info({ count: slices.length }, "Learning cycle: patterns mined and saved");
    }

    // ── Calibrate weights ──────────────────────────────────────────────────
    if (n >= MIN_CALIBRATION_SETUPS) {
      const { multipliers, lifts } = await calibrateWeights(tracked);
      const effectiveWeights = normalizeWeights(multipliers);

      await db.insert(optionDiscountWeightsTable).values({
        id:         randomUUID(),
        computedAt,
        sampleSize: n,
        dropMagnitudeMultiplier:   multipliers.drop,
        trendMultiplier:           multipliers.trend,
        volOiMultiplier:           multipliers.volOi,
        strikeProximityMultiplier: multipliers.strike,
        ...effectiveWeights,
        dropLift:   lifts.drop,
        trendLift:  lifts.trend,
        volOiLift:  lifts.volOi,
        strikeLift: lifts.strike,
      });

      // Bust the in-memory cache so the next scan picks up fresh weights
      invalidateWeightsCache();

      logger.info(
        {
          n,
          multipliers,
          effectiveWeights,
          lifts,
        },
        "Learning cycle: weights calibrated and saved"
      );
    } else {
      logger.info(
        { n, needed: MIN_CALIBRATION_SETUPS },
        "Learning cycle: not enough setups for weight calibration yet"
      );
    }
  } catch (err) {
    logger.warn({ err }, "Learning cycle failed — scan results unaffected");
  }
}

// ── 5. Load latest patterns for insights/admin display ───────────────────────

export async function loadLatestPatterns(): Promise<PatternSlice[]> {
  try {
    // Get the most recent computedAt timestamp
    const latest = await db
      .select({ computedAt: optionDiscountPatternsTable.computedAt })
      .from(optionDiscountPatternsTable)
      .orderBy(desc(optionDiscountPatternsTable.computedAt))
      .limit(1);

    if (latest.length === 0) return [];

    const rows = await db
      .select()
      .from(optionDiscountPatternsTable)
      .where(eq(optionDiscountPatternsTable.computedAt, latest[0]!.computedAt));

    return rows.map((r) => ({
      patternType:   r.patternType,
      key:           r.key,
      sampleSize:    r.sampleSize,
      winRate:       r.winRate,
      avgPeakReturn: r.avgPeakReturn,
      t1HitRate:     r.t1HitRate,
      t2HitRate:     r.t2HitRate,
      t3HitRate:     r.t3HitRate,
    }));
  } catch (err) {
    logger.warn({ err }, "loadLatestPatterns failed");
    return [];
  }
}
