/**
 * AI-powered strategy insights generator.
 *
 * Analyzes the option_discounts history table to find patterns — which tiers
 * win, which underlying signals predict T1/T2/T3 hits, what average returns
 * look like — then passes a structured summary to Gemini for natural-language
 * interpretation. Results are cached for 6 hours so we don't hammer the API.
 */

import { db, optionDiscountsTable } from "@workspace/db";
import { eq, and, isNotNull } from "drizzle-orm";
import { logger } from "./logger";
import { loadLatestPatterns, loadLearnedWeights, BASE_WEIGHTS, type PatternSlice, type LearnedWeights } from "./pattern-miner";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface TierStats {
  totalSetups: number;       // all archived rows for this tier
  trackedSetups: number;     // rows that have peakReturnPct data
  winRate: number;           // fraction of TRACKED rows with peakReturnPct > 0
  t1HitRate: number;         // fraction of TRACKED rows that hit T1
  t2HitRate: number;
  t3HitRate: number;
  avgPeakReturn: number;
}

export interface InsightsStats {
  totalArchived: number;      // all archived rows (including pre-feature)
  trackedRows: number;        // rows WITH peakReturnPct (post-feature, meaningful)
  trackingCoveragePct: number; // trackedRows / totalArchived as %
  winRate: number;            // computed from trackedRows only
  avgPeakReturn: number;
  t1HitRate: number;          // computed from trackedRows only
  t2HitRate: number;
  t3HitRate: number;
  byTier: Record<string, TierStats>;
  topSymbols: Array<{
    symbol: string;
    totalCount: number;
    trackedCount: number;
    winRate: number;
    avgReturn: number;
    t1Hits: number;
  }>;
  dataQualityNote: string;
}

export interface InsightsResult {
  insights: string[];
  stats: InsightsStats;
  patterns: PatternSlice[];
  learnedWeights: LearnedWeights | null;
  generatedAt: string;
  cached: boolean;
  dataWarning: string | null; // shown to user when data is too immature
}

let cache: { result: InsightsResult; expiresAt: number } | null = null;

// ── Stats aggregation ─────────────────────────────────────────────────────────

async function computeStats(): Promise<InsightsStats> {
  // Fetch ALL archived rows that have an entry price
  const rows = await db
    .select()
    .from(optionDiscountsTable)
    .where(
      and(
        eq(optionDiscountsTable.isActive, false),
        isNotNull(optionDiscountsTable.triggerPrice),
      )
    );

  if (rows.length === 0) {
    return {
      totalArchived: 0, trackedRows: 0, trackingCoveragePct: 0,
      winRate: 0, avgPeakReturn: 0, t1HitRate: 0, t2HitRate: 0, t3HitRate: 0,
      byTier: {}, topSymbols: [],
      dataQualityNote: "No archived setups yet.",
    };
  }

  // Split: rows with vs without peakReturnPct (the post-feature "tracked" subset)
  const tracked    = rows.filter((r) => r.peakReturnPct != null);
  const wins       = tracked.filter((r) => (r.peakReturnPct ?? 0) > 0);
  const t1s        = tracked.filter((r) => r.t1HitAt != null);
  const t2s        = tracked.filter((r) => r.t2HitAt != null);
  const t3s        = tracked.filter((r) => r.t3HitAt != null);

  const coveragePct = Math.round((tracked.length / rows.length) * 100);
  const avgPeakReturn = tracked.length > 0
    ? tracked.reduce((s, r) => s + (r.peakReturnPct ?? 0), 0) / tracked.length
    : 0;

  // Per-tier breakdown — use tracked subset only for rates
  const tiers = ["bounce", "swing", "position"] as const;
  const byTier: Record<string, TierStats> = {};
  for (const tier of tiers) {
    const all = rows.filter((r) => r.tier === tier);
    const tr  = all.filter((r) => r.peakReturnPct != null);
    if (all.length === 0) continue;
    byTier[tier] = {
      totalSetups:  all.length,
      trackedSetups: tr.length,
      winRate:      tr.length > 0 ? tr.filter((r) => (r.peakReturnPct ?? 0) > 0).length / tr.length : 0,
      t1HitRate:    tr.length > 0 ? tr.filter((r) => r.t1HitAt != null).length / tr.length : 0,
      t2HitRate:    tr.length > 0 ? tr.filter((r) => r.t2HitAt != null).length / tr.length : 0,
      t3HitRate:    tr.length > 0 ? tr.filter((r) => r.t3HitAt != null).length / tr.length : 0,
      avgPeakReturn: tr.length > 0
        ? tr.reduce((s, r) => s + (r.peakReturnPct ?? 0), 0) / tr.length
        : 0,
    };
  }

  // Per-symbol breakdown — use tracked subset for rates, show total count too
  const symbolMap = new Map<string, {
    total: number; returns: number[]; wins: number; t1Hits: number;
  }>();
  for (const row of rows) {
    const e = symbolMap.get(row.symbol) ?? { total: 0, returns: [], wins: 0, t1Hits: 0 };
    e.total++;
    if (row.peakReturnPct != null) {
      e.returns.push(row.peakReturnPct);
      if (row.peakReturnPct > 0) e.wins++;
      if (row.t1HitAt != null) e.t1Hits++;
    }
    symbolMap.set(row.symbol, e);
  }
  const topSymbols = Array.from(symbolMap.entries())
    .filter(([, v]) => v.returns.length >= 2) // only symbols with enough tracked data
    .map(([symbol, v]) => ({
      symbol,
      totalCount:   v.total,
      trackedCount: v.returns.length,
      winRate:      v.returns.length > 0 ? v.wins / v.returns.length : 0,
      avgReturn:    v.returns.length > 0 ? v.returns.reduce((a, b) => a + b, 0) / v.returns.length : 0,
      t1Hits:       v.t1Hits,
    }))
    .sort((a, b) => b.trackedCount - a.trackedCount)
    .slice(0, 12);

  let dataQualityNote: string;
  if (coveragePct < 10) {
    dataQualityNote = `Only ${tracked.length} of ${rows.length} archived setups have outcome tracking data (${coveragePct}%). Milestone tracking (T1/T2/T3) and peak return recording was recently added, so historical rows don't have this data. Stats below are from the ${tracked.length} recently-tracked setups only.`;
  } else if (coveragePct < 50) {
    dataQualityNote = `${tracked.length} of ${rows.length} archived setups (${coveragePct}%) have outcome tracking. The remaining ${rows.length - tracked.length} predate the tracking feature. T1/T2/T3 rates and win rates are calculated from tracked setups only.`;
  } else {
    dataQualityNote = `${tracked.length} of ${rows.length} archived setups (${coveragePct}%) have full outcome tracking data.`;
  }

  return {
    totalArchived: rows.length,
    trackedRows: tracked.length,
    trackingCoveragePct: coveragePct,
    winRate:    tracked.length > 0 ? wins.length / tracked.length : 0,
    avgPeakReturn: Math.round(avgPeakReturn * 10) / 10,
    t1HitRate:  tracked.length > 0 ? t1s.length / tracked.length : 0,
    t2HitRate:  tracked.length > 0 ? t2s.length / tracked.length : 0,
    t3HitRate:  tracked.length > 0 ? t3s.length / tracked.length : 0,
    byTier,
    topSymbols,
    dataQualityNote,
  };
}

// ── Gemini call ───────────────────────────────────────────────────────────────

async function callGemini(stats: InsightsStats, patterns: PatternSlice[], weights: LearnedWeights | null): Promise<string[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    logger.warn("GEMINI_API_KEY not set — skipping AI insights");
    return ["AI insights unavailable: GEMINI_API_KEY not configured."];
  }

  const coveragePct = stats.trackingCoveragePct;

  // Build a context-aware prompt that accounts for data maturity
  const dataMaturityContext = coveragePct < 20
    ? `CRITICAL DATA CONTEXT: Outcome tracking (peakReturnPct, T1/T2/T3 milestone timestamps) is a RECENTLY ADDED feature. Only ${stats.trackedRows} of ${stats.totalArchived} archived setups (${coveragePct}%) have any tracking data. The remaining ${stats.totalArchived - stats.trackedRows} rows predate the feature and have NULL for all outcome columns. This means:
- T1/T2/T3 hit rates computed from all archived rows would show ~0% simply because the columns didn't exist — NOT because the strategy never works
- All win rate and return statistics are from the ${stats.trackedRows} recently-tracked setups only
- You MUST acknowledge this data immaturity prominently in your insights
- Do NOT draw strong conclusions about strategy performance from this early sample
- Focus on what CAN be observed from the available data and what to watch for as more data accumulates`
    : coveragePct < 60
    ? `DATA CONTEXT: Outcome tracking is relatively new. ${stats.trackedRows} of ${stats.totalArchived} archived setups (${coveragePct}%) have tracking data. T1/T2/T3 hit rates and win rates are computed from tracked setups only. Historical rows (${stats.totalArchived - stats.trackedRows} total) predate this feature. Acknowledge data immaturity where relevant but don't let it dominate every insight.`
    : `DATA CONTEXT: ${stats.trackedRows} of ${stats.totalArchived} archived setups (${coveragePct}%) have full outcome tracking. Data is reasonably mature for analysis.`;

  // Format pattern slices for the prompt
  const byTierPatterns   = patterns.filter((p) => p.patternType === "by_tier");
  const byBandPatterns   = patterns.filter((p) => p.patternType === "by_conviction_band");
  const byDepthPatterns  = patterns.filter((p) => p.patternType === "by_discount_depth");
  const byTickerPatterns = patterns.filter((p) => p.patternType === "by_ticker" && p.sampleSize >= 5);
  const byTrendPatterns  = patterns.filter((p) => p.patternType === "by_trend");

  const patternsSection = patterns.length > 0
    ? `\nLEARNED PATTERN DATA (from ${stats.trackedRows} tracked setups):
By tier: ${JSON.stringify(byTierPatterns.map((p) => ({ key: p.key, n: p.sampleSize, wr: `${Math.round(p.winRate*100)}%`, avg: `${p.avgPeakReturn}%`, t1: `${Math.round(p.t1HitRate*100)}%` })))}
By conviction band: ${JSON.stringify(byBandPatterns.map((p) => ({ key: p.key, n: p.sampleSize, wr: `${Math.round(p.winRate*100)}%`, avg: `${p.avgPeakReturn}%` })))}
By discount depth: ${JSON.stringify(byDepthPatterns.map((p) => ({ key: p.key, n: p.sampleSize, wr: `${Math.round(p.winRate*100)}%`, avg: `${p.avgPeakReturn}%` })))}
By underlying trend: ${JSON.stringify(byTrendPatterns.map((p) => ({ key: p.key, n: p.sampleSize, wr: `${Math.round(p.winRate*100)}%` })))}
Top tickers by data: ${JSON.stringify(byTickerPatterns.slice(0,8).map((p) => ({ ticker: p.key, n: p.sampleSize, wr: `${Math.round(p.winRate*100)}%`, avg: `${p.avgPeakReturn}%` })))}`
    : "\nNo pattern data yet — not enough resolved setups.";

  const weightsSection = weights && weights.sampleSize >= 20
    ? `\nLEARNED CONVICTION WEIGHTS (auto-calibrated from ${weights.sampleSize} setups):
Current effective weights (sum=100): Drop=${weights.dropMagnitudeWeight} Trend=${weights.trendWeight} Vol/OI=${weights.volOiWeight} Strike=${weights.strikeProximityWeight}
Component lifts (positive = this factor predicts wins): Drop=${weights.dropLift?.toFixed(2) ?? "n/a"} Trend=${weights.trendLift?.toFixed(2) ?? "n/a"} Vol/OI=${weights.volOiLift?.toFixed(2) ?? "n/a"} Strike=${weights.strikeLift?.toFixed(2) ?? "n/a"}`
    : "\nConviction weights: still using base formula (need 20+ resolved setups to calibrate).";

  const prompt = `You are the intelligence engine behind a proprietary discounted options trading formula. The strategy identifies call options that have dropped 40–75%+ from their 90-day peak price, categorizes them as Bounce (3–13 DTE), Swing (14–45 DTE), or Position (46+ DTE) setups, and buys them expecting a mean-reversion bounce.

The formula scores every setup on four components: drop magnitude, pre-drop trend, volume/OI ratio, and strike proximity. The scoring weights are now SELF-CALIBRATING — they drift toward what actually wins based on accumulated trade history. This is a proprietary learning system.

${dataMaturityContext}
${patternsSection}
${weightsSection}

Overall stats (tracked setups only):
${JSON.stringify({ winRate: `${Math.round(stats.winRate*100)}%`, avgPeakReturn: `${stats.avgPeakReturn}%`, t1HitRate: `${Math.round(stats.t1HitRate*100)}%`, t2HitRate: `${Math.round(stats.t2HitRate*100)}%`, t3HitRate: `${Math.round(stats.t3HitRate*100)}%`, tracked: stats.trackedRows, archived: stats.totalArchived }, null, 2)}

Write 4–6 sharp, specific insights for Ben (the trader/owner). These are for his eyes only — be direct and honest, no fluff. Guidelines:
1. Lead with the most actionable finding from the pattern data — which tier, band, depth, or ticker is showing the best results.
2. If the conviction weights have shifted from the base (35/25/25/15), explain what the data is saying: which component is pulling its weight and which isn't.
3. Be specific — cite actual numbers. "Swing setups at 60–74% discount are winning 72% of the time on 11 setups" is good. "Results look promising" is useless.
4. If a pattern is surprising or counter-intuitive, flag it.
5. End with one forward-looking note: what to watch for as the next batch of setups resolves.
6. One brief caveat about sample size is fine — don't repeat it in every bullet.

Respond ONLY with a JSON array of strings, one insight per string. No preamble.
["Insight 1.", "Insight 2.", ...]`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens: 8192,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(30000),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      logger.warn({ status: res.status, err: errText }, "Gemini insights call failed");
      return ["AI insights temporarily unavailable."];
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
    const parsed = JSON.parse(text) as string[];
    return Array.isArray(parsed) ? parsed : ["Could not parse AI insights."];
  } catch (err) {
    logger.warn({ err }, "Gemini insights call threw");
    return ["AI insights temporarily unavailable."];
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/** Generate (or return cached) strategy insights. */
export async function getInsights(forceRefresh = false): Promise<InsightsResult> {
  const now = Date.now();

  if (!forceRefresh && cache && cache.expiresAt > now) {
    return { ...cache.result, cached: true };
  }

  const stats = await computeStats();

  // Not enough tracked data at all
  if (stats.totalArchived < 5) {
    const result: InsightsResult = {
      insights: [
        `Only ${stats.totalArchived} archived setups so far. Run more scans to build enough history for pattern analysis.`,
      ],
      stats,
      patterns: [],
      learnedWeights: null,
      generatedAt: new Date().toISOString(),
      cached: false,
      dataWarning: null,
    };
    cache = { result, expiresAt: now + 30 * 60 * 1000 };
    return result;
  }

  // Load patterns and learned weights in parallel
  const [patterns, learnedWeights] = await Promise.all([
    loadLatestPatterns(),
    loadLearnedWeights(),
  ]);

  const insights = await callGemini(stats, patterns, learnedWeights);

  // Surface a user-facing warning when tracked data is very sparse
  let dataWarning: string | null = null;
  if (stats.trackingCoveragePct < 5) {
    dataWarning = `Only ${stats.trackedRows} of ${stats.totalArchived} setups have outcome data so far — milestone tracking was just added. Stats and insights will improve as more setups complete their lifecycle.`;
  } else if (stats.trackingCoveragePct < 20) {
    dataWarning = `Early data: ${stats.trackedRows} tracked setups out of ${stats.totalArchived} total archived. Patterns will sharpen as coverage grows.`;
  }

  const result: InsightsResult = {
    insights,
    stats,
    patterns,
    learnedWeights,
    generatedAt: new Date().toISOString(),
    cached: false,
    dataWarning,
  };

  cache = { result, expiresAt: now + CACHE_TTL_MS };
  return result;
}

/** Call after each scan completes so insights refresh in the background. */
export function scheduleInsightsRefresh(): void {
  setTimeout(() => {
    getInsights(true).catch((err) =>
      logger.warn({ err }, "Background insights refresh failed")
    );
  }, 2000);
}
