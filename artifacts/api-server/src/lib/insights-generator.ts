/**
 * AI-powered strategy insights generator.
 *
 * Analyzes the option_discounts history table to find patterns — which tiers
 * win, which underlying signals predict T1/T2/T3 hits, what average returns
 * look like — then passes a structured summary to Gemini for natural-language
 * interpretation. Results are cached for 6 hours so we don't hammer the API.
 */

import { db, optionDiscountsTable } from "@workspace/db";
import { eq, and, isNotNull, sql } from "drizzle-orm";
import { logger } from "./logger";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface TierStats {
  count: number;
  winRate: number;        // fraction with peakReturnPct > 0
  t1HitRate: number;
  t2HitRate: number;
  t3HitRate: number;
  avgPeakReturn: number;
}

export interface InsightsStats {
  totalAnalyzed: number;
  winRate: number;
  avgPeakReturn: number;
  t1HitRate: number;
  t2HitRate: number;
  t3HitRate: number;
  byTier: Record<string, TierStats>;
  topSymbols: Array<{ symbol: string; winRate: number; count: number; avgReturn: number }>;
}

export interface InsightsResult {
  insights: string[];
  stats: InsightsStats;
  generatedAt: string;
  cached: boolean;
}

let cache: { result: InsightsResult; expiresAt: number } | null = null;

// ── Stats aggregation ─────────────────────────────────────────────────────────

async function computeStats(): Promise<InsightsStats> {
  // Only analyze rows where we have entry data (needed to judge outcome)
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
      totalAnalyzed: 0, winRate: 0, avgPeakReturn: 0,
      t1HitRate: 0, t2HitRate: 0, t3HitRate: 0,
      byTier: {}, topSymbols: [],
    };
  }

  // Rows with peakReturnPct recorded
  const withReturn = rows.filter((r) => r.peakReturnPct != null);
  const wins       = withReturn.filter((r) => (r.peakReturnPct ?? 0) > 0);
  const t1s        = rows.filter((r) => r.t1HitAt != null);
  const t2s        = rows.filter((r) => r.t2HitAt != null);
  const t3s        = rows.filter((r) => r.t3HitAt != null);

  const avgPeakReturn = withReturn.length > 0
    ? withReturn.reduce((s, r) => s + (r.peakReturnPct ?? 0), 0) / withReturn.length
    : 0;

  // Per-tier breakdown
  const tiers = ["bounce", "swing", "position"] as const;
  const byTier: Record<string, TierStats> = {};
  for (const tier of tiers) {
    const tr = rows.filter((r) => r.tier === tier);
    if (tr.length === 0) continue;
    const trWithReturn = tr.filter((r) => r.peakReturnPct != null);
    byTier[tier] = {
      count: tr.length,
      winRate:    trWithReturn.length > 0 ? tr.filter((r) => (r.peakReturnPct ?? 0) > 0).length / trWithReturn.length : 0,
      t1HitRate:  tr.filter((r) => r.t1HitAt != null).length / tr.length,
      t2HitRate:  tr.filter((r) => r.t2HitAt != null).length / tr.length,
      t3HitRate:  tr.filter((r) => r.t3HitAt != null).length / tr.length,
      avgPeakReturn: trWithReturn.length > 0
        ? trWithReturn.reduce((s, r) => s + (r.peakReturnPct ?? 0), 0) / trWithReturn.length
        : 0,
    };
  }

  // Per-symbol breakdown (top 10 by count)
  const symbolMap = new Map<string, { returns: number[]; wins: number; count: number }>();
  for (const row of rows) {
    const entry = symbolMap.get(row.symbol) ?? { returns: [], wins: 0, count: 0 };
    entry.count++;
    if (row.peakReturnPct != null) {
      entry.returns.push(row.peakReturnPct);
      if (row.peakReturnPct > 0) entry.wins++;
    }
    symbolMap.set(row.symbol, entry);
  }
  const topSymbols = Array.from(symbolMap.entries())
    .filter(([, v]) => v.returns.length >= 2)
    .map(([symbol, v]) => ({
      symbol,
      count: v.count,
      winRate: v.returns.length > 0 ? v.wins / v.returns.length : 0,
      avgReturn: v.returns.length > 0 ? v.returns.reduce((a, b) => a + b, 0) / v.returns.length : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    totalAnalyzed: rows.length,
    winRate:     withReturn.length > 0 ? wins.length / withReturn.length : 0,
    avgPeakReturn: Math.round(avgPeakReturn * 10) / 10,
    t1HitRate:   rows.length > 0 ? t1s.length / rows.length : 0,
    t2HitRate:   rows.length > 0 ? t2s.length / rows.length : 0,
    t3HitRate:   rows.length > 0 ? t3s.length / rows.length : 0,
    byTier,
    topSymbols,
  };
}

// ── Gemini call ───────────────────────────────────────────────────────────────

async function callGemini(stats: InsightsStats): Promise<string[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    logger.warn("GEMINI_API_KEY not set — skipping AI insights");
    return ["AI insights unavailable: GEMINI_API_KEY not configured."];
  }

  const prompt = `You are analyzing a discounted options trading strategy. The strategy buys deeply discounted call options on quality stocks after a pullback. Here are the performance stats from real historical setups:

${JSON.stringify(stats, null, 2)}

Stats definitions:
- winRate: fraction of setups where peakReturnPct > 0 (option went up vs entry)
- t1HitRate: fraction that hit +50% gain (T1 milestone)
- t2HitRate: fraction that hit +100% gain (T2 milestone)  
- t3HitRate: fraction that hit +200% gain (T3 milestone)
- avgPeakReturn: average peak return % (negative = most setups lost money before closing)
- byTier: bounce (3-13 DTE), swing (14-45 DTE), position (46+ DTE)

Write 4-5 sharp, data-driven insights about what this data reveals. Be specific — cite the numbers. Focus on:
1. Which tier performs best/worst and why the data suggests that
2. Whether T1/T2 hit rates suggest the entry timing is working
3. Any notable patterns in the per-symbol breakdown
4. What the strategy should do more/less of based on this data

Be honest — if the data shows poor performance, say so clearly. Do not be generic or fluffy.

Respond ONLY with a JSON array of strings, one insight per string. Example format:
["Insight 1 text here.", "Insight 2 text here.", ...]`;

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

  // Need at least a handful of rows to say anything meaningful
  if (stats.totalAnalyzed < 5) {
    const result: InsightsResult = {
      insights: [
        `Only ${stats.totalAnalyzed} archived setups so far. Run more scans to build enough history for meaningful pattern analysis.`,
      ],
      stats,
      generatedAt: new Date().toISOString(),
      cached: false,
    };
    cache = { result, expiresAt: now + 30 * 60 * 1000 }; // retry in 30 min
    return result;
  }

  const insights = await callGemini(stats);
  const result: InsightsResult = {
    insights,
    stats,
    generatedAt: new Date().toISOString(),
    cached: false,
  };

  cache = { result, expiresAt: now + CACHE_TTL_MS };
  return result;
}

/** Call after each scan completes so insights refresh in the background. */
export function scheduleInsightsRefresh(): void {
  // Fire-and-forget, don't block the scan
  setTimeout(() => {
    getInsights(true).catch((err) =>
      logger.warn({ err }, "Background insights refresh failed")
    );
  }, 2000);
}
