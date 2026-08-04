import { Router, type IRouter } from "express";
import { desc, eq, and, sql } from "drizzle-orm";
import { db, optionDiscountsTable } from "@workspace/db";
import { z } from "zod";
import { runDiscountScan, fetchOptionHistory, DISCOUNT_WATCHLIST, fetchMarketPulse, fetchFlushBoard } from "../../lib/discount-scanner";
import { getInsights, scheduleInsightsRefresh } from "../../lib/insights-generator";
import { runLearningCycle } from "../../lib/pattern-miner";

const router: IRouter = Router();

const TierEnum = z.enum(["bounce", "swing", "position", "flash"]);

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Compute DTE-scaled target prices from trigger price (#11).
 *
 * Short-dated bounce plays need smaller, faster targets — a 5-DTE option physically
 * cannot hold for a +100% swing-style move. Longer positions get wider targets.
 *
 *   flash     : T1 +30%  T2 +75%   T3 +150%   (1-14 DTE Flash Discount play)
 *   bounce    : T1 +40%  T2 +90%   T3 +175%   (3-13 DTE)
 *   swing     : T1 +50%  T2 +100%  T3 +200%   (14-45 DTE — unchanged)
 *   position  : T1 +60%  T2 +120%  T3 +250%   (46+ DTE)
 */
function computeTargets(
  triggerPrice: number | null,
  currentPrice: number,
  peakPrice: number,
  tier: string = "swing",
) {
  if (!triggerPrice || triggerPrice <= 0) return { t1: null, t2: null, t3: null };
  const [m1, m2, m3] =
    tier === "flash"     ? [1.30, 1.75, 2.50] :
    tier === "bounce"    ? [1.40, 1.90, 2.75] :
    tier === "position"  ? [1.60, 2.20, 3.50] :
                           [1.50, 2.00, 3.00]; // swing default
  const t1 = Math.round(triggerPrice * m1 * 100) / 100;
  const t2 = Math.round(triggerPrice * m2 * 100) / 100;
  const t3 = Math.round(Math.min(triggerPrice * m3, peakPrice * 0.90) * 100) / 100;
  return { t1, t2, t3 };
}

/**
 * Recommended target tier based on conviction score.
 */
function recommendedTarget(convictionScore: number | null): "conservative" | "moderate" | "aggressive" {
  if ((convictionScore ?? 0) >= 65) return "aggressive";
  if ((convictionScore ?? 0) >= 45) return "moderate";
  return "conservative";
}

/**
 * Human-readable reason string — tells the user WHY this setup is showing up.
 * Built from stored signals without revealing proprietary indicator names.
 */
function buildReason(
  dropPct: number | null,
  trend: string | null,
  recentDrop: boolean,
  volOiRatio: number | null,
  convictionScore: number | null,
): string {
  const parts: string[] = [];

  // Lead with what caused the option discount
  if (recentDrop) {
    parts.push("Single-session flush");
  } else if (dropPct != null && dropPct < -8) {
    parts.push(`${Math.abs(dropPct).toFixed(1)}% stock drop`);
  } else if (dropPct != null && dropPct < -4) {
    parts.push(`${Math.abs(dropPct).toFixed(1)}% pullback`);
  } else if (dropPct != null && dropPct < -2) {
    parts.push("Recent dip");
  }

  // Current stock posture
  if (trend === "up")   parts.push("recovering");
  else if (trend === "flat") parts.push("consolidating");
  else if (trend === "down") parts.push("⚠ still declining");

  // Unusual volume signal
  if (volOiRatio != null && volOiRatio > 1.5) {
    parts.push(`${volOiRatio.toFixed(1)}× vol/OI 🔥`);
  } else if (volOiRatio != null && volOiRatio > 0.5) {
    parts.push(`${volOiRatio.toFixed(1)}× vol/OI`);
  }

  return parts.join(" · ") || "Discounted call setup";
}

/**
 * Format a single opportunity row for the API response.
 * Computes derived fields (targets, recommended target, reason) at query time.
 */
function formatOpportunity(r: typeof optionDiscountsTable.$inferSelect) {
  const targets    = computeTargets(r.triggerPrice ?? null, r.currentPrice, r.peakPrice, r.tier ?? "swing");
  const recTarget  = recommendedTarget(r.convictionScore ?? null);
  const reason     = buildReason(
    r.underlyingDropPct ?? null,
    r.underlyingTrend   ?? null,
    r.underlyingRecentDrop ?? false,
    r.volOiRatio        ?? null,
    r.convictionScore   ?? null,
  );

  return {
    id:              r.id,
    symbol:          r.symbol,
    companyName:     r.companyName,
    contractTicker:  r.contractTicker,
    strike:          r.strike,
    expiry:          r.expiry,
    optionType:      r.optionType,
    peakPrice:       r.peakPrice,
    peakDate:        r.peakDate,
    currentPrice:    r.currentPrice,
    discountPct:     r.discountPct,
    tier:            r.tier,
    underlyingPrice: r.underlyingPrice,
    openInterest:    r.openInterest    ?? null,
    dayVolume:       r.dayVolume       ?? null,
    dte:             r.dte,
    triggerDate:     r.triggerDate     ?? null,
    triggerPrice:    r.triggerPrice    ?? null,
    underlyingPctOffLow:  r.underlyingPctOffLow  ?? null,
    underlyingTrend:      r.underlyingTrend      ?? null,
    underlyingRecentDrop: r.underlyingRecentDrop ?? false,
    // Conviction & signals
    convictionScore: r.convictionScore  ?? null,
    volOiRatio:      r.volOiRatio       ?? null,
    underlyingDropPct: r.underlyingDropPct ?? null,
    // Computed targets (fixed from trigger price)
    target1:  targets.t1,
    target2:  targets.t2,
    target3:  targets.t3,
    target1Hit: targets.t1 != null ? r.currentPrice >= targets.t1 : false,
    target2Hit: targets.t2 != null ? r.currentPrice >= targets.t2 : false,
    target3Hit: targets.t3 != null ? r.currentPrice >= targets.t3 : false,
    // Milestone hit timestamps — stamped by the scanner when price crossed T1/T2/T3
    t1HitAt: r.t1HitAt?.toISOString() ?? null,
    t2HitAt: r.t2HitAt?.toISOString() ?? null,
    t3HitAt: r.t3HitAt?.toISOString() ?? null,
    peakReturnPct: r.peakReturnPct ?? null,
    recommendedTarget: recTarget,
    reason,
    scannedAt: r.scannedAt.toISOString(),
  };
}

// ─── GET /discount-options/opportunities ─────────────────────────────────────

router.get("/discount-options/opportunities", async (req, res): Promise<void> => {
  const tierRaw   = req.query.tier as string | undefined;
  const symbolRaw = req.query.symbol as string | undefined;

  const tier = tierRaw ? TierEnum.safeParse(tierRaw) : null;
  if (tier && !tier.success) {
    res.status(400).json({ error: "Invalid tier. Must be bounce, swing, position, or flash." });
    return;
  }

  const conditions = [eq(optionDiscountsTable.isActive, true)];
  if (tier?.data)  conditions.push(eq(optionDiscountsTable.tier, tier.data));
  if (symbolRaw)   conditions.push(eq(optionDiscountsTable.symbol, symbolRaw.toUpperCase()));

  const rows = await db
    .select()
    .from(optionDiscountsTable)
    .where(and(...conditions))
    // Default sort: highest conviction first
    .orderBy(desc(optionDiscountsTable.convictionScore));

  res.json(rows.map(formatOpportunity));
});

// ─── GET /discount-options/opportunities/:id/history ─────────────────────────

router.get("/discount-options/opportunities/:id/history", async (req, res): Promise<void> => {
  const idRaw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

  const [row] = await db
    .select()
    .from(optionDiscountsTable)
    .where(eq(optionDiscountsTable.id, idRaw ?? ""))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Opportunity not found" });
    return;
  }

  const history = await fetchOptionHistory(row.contractTicker);
  const dte     = Math.round((new Date(row.expiry).getTime() - Date.now()) / 86400000);
  const targets  = computeTargets(row.triggerPrice ?? null, row.currentPrice, row.peakPrice, row.tier ?? "swing");

  res.json({
    id:              row.id,
    symbol:          row.symbol,
    contractTicker:  row.contractTicker,
    strike:          row.strike,
    expiry:          row.expiry,
    peakPrice:       row.peakPrice,
    peakDate:        row.peakDate,
    currentPrice:    row.currentPrice,
    discountPct:     row.discountPct,
    tier:            row.tier,
    underlyingPrice: row.underlyingPrice,
    underlyingPctOffLow:  row.underlyingPctOffLow  ?? null,
    underlyingTrend:      row.underlyingTrend      ?? null,
    underlyingRecentDrop: row.underlyingRecentDrop ?? false,
    convictionScore: row.convictionScore  ?? null,
    volOiRatio:      row.volOiRatio       ?? null,
    underlyingDropPct: row.underlyingDropPct ?? null,
    target1: targets.t1,
    target2: targets.t2,
    target3: targets.t3,
    target1Hit: targets.t1 != null ? row.currentPrice >= targets.t1 : false,
    target2Hit: targets.t2 != null ? row.currentPrice >= targets.t2 : false,
    target3Hit: targets.t3 != null ? row.currentPrice >= targets.t3 : false,
    t1HitAt: row.t1HitAt?.toISOString() ?? null,
    t2HitAt: row.t2HitAt?.toISOString() ?? null,
    t3HitAt: row.t3HitAt?.toISOString() ?? null,
    peakReturnPct: row.peakReturnPct ?? null,
    recommendedTarget: recommendedTarget(row.convictionScore ?? null),
    reason: buildReason(
      row.underlyingDropPct ?? null,
      row.underlyingTrend   ?? null,
      row.underlyingRecentDrop ?? false,
      row.volOiRatio        ?? null,
      row.convictionScore   ?? null,
    ),
    dte,
    triggerDate:  row.triggerDate  ?? null,
    triggerPrice: row.triggerPrice ?? null,
    bars:         history?.bars    ?? [],
  });
});

// ─── GET /discount-options/history ───────────────────────────────────────────

router.get("/discount-options/history", async (req, res): Promise<void> => {
  const symbolRaw  = req.query.symbol as string | undefined;
  const tierRaw    = req.query.tier   as string | undefined;
  const limitRaw   = req.query.limit  as string | undefined;
  const offsetRaw  = req.query.offset as string | undefined;

  const limit  = Math.min(parseInt(limitRaw  ?? "60", 10), 150);
  const offset = Math.max(parseInt(offsetRaw ?? "0",  10), 0);

  const tier = tierRaw ? TierEnum.safeParse(tierRaw) : null;
  if (tier && !tier.success) {
    res.status(400).json({ error: "Invalid tier." });
    return;
  }

  const conditions = [eq(optionDiscountsTable.isActive, false)];
  if (tier?.data)  conditions.push(eq(optionDiscountsTable.tier, tier.data));
  if (symbolRaw)   conditions.push(eq(optionDiscountsTable.symbol, symbolRaw.toUpperCase()));

  const rows = await db
    .select()
    .from(optionDiscountsTable)
    .where(and(...conditions))
    .orderBy(
      desc(sql`coalesce(${optionDiscountsTable.archivedAt}, ${optionDiscountsTable.scannedAt})`),
      desc(optionDiscountsTable.createdAt),
    )
    .limit(limit)
    .offset(offset);

  res.json(rows.map((r) => ({
    ...formatOpportunity(r),
    archivedReason: r.archivedReason ?? null,
    archivedAt:     r.archivedAt?.toISOString() ?? null,
  })));
});

// ─── GET /discount-options/ai-insights ───────────────────────────────────────
// Public callers get a slim status-only response.
// Admin callers (x-bdt-admin header matching BDT_ADMIN_SECRET) get the full breakdown.

router.get("/discount-options/ai-insights", async (req, res): Promise<void> => {
  const adminSecret  = process.env.BDT_ADMIN_SECRET;
  const adminSecret2 = process.env.BDT_ADMIN_KEY_2;
  const provided     = req.headers["x-bdt-admin"] as string | undefined;
  const isAdmin      = !!provided && (
    (!!adminSecret  && provided === adminSecret)  ||
    (!!adminSecret2 && provided === adminSecret2)
  );

  if (!isAdmin) {
    // Public response: just confirms the system is running
    res.json({ status: "active", adminOnly: true });
    return;
  }

  const force = req.query.refresh === "true";
  try {
    const result = await getInsights(force);
    res.json({ ...result, adminOnly: false });
  } catch (err) {
    req.log.error({ err }, "AI insights failed");
    res.status(500).json({ error: "Could not generate insights" });
  }
});

// ─── POST /discount-options/scan ─────────────────────────────────────────────

router.post("/discount-options/scan", async (req, res): Promise<void> => {
  req.log.info("Discount options scan triggered");
  try {
    const result = await runDiscountScan();
    // Run learning cycle in background — mines patterns, calibrates weights
    setTimeout(() => {
      runLearningCycle().catch((err) =>
        req.log.warn({ err }, "Background learning cycle failed")
      );
      scheduleInsightsRefresh();
    }, 3000);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Discount scan failed");
    res.status(500).json({ error: "Scan failed" });
  }
});

// ─── POST /discount-options/learn ────────────────────────────────────────────
// Admin-only: trigger the learning cycle immediately without running a full scan.

router.post("/discount-options/learn", async (req, res): Promise<void> => {
  const adminSecret = process.env.BDT_ADMIN_SECRET;
  const provided    = req.headers["x-bdt-admin"];
  if (!adminSecret || provided !== adminSecret) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  try {
    await runLearningCycle();
    res.json({ ok: true, message: "Learning cycle complete" });
  } catch (err) {
    req.log.error({ err }, "Learning cycle failed");
    res.status(500).json({ error: "Learning cycle failed" });
  }
});

// ─── GET /discount-options/dashboard ─────────────────────────────────────────

router.get("/discount-options/dashboard", async (req, res): Promise<void> => {
  const allActive = await db
    .select()
    .from(optionDiscountsTable)
    .where(eq(optionDiscountsTable.isActive, true))
    .orderBy(desc(optionDiscountsTable.convictionScore));

  const counts = { bounce: 0, swing: 0, position: 0 };
  for (const r of allActive) {
    if (r.tier === "bounce")        counts.bounce++;
    else if (r.tier === "swing")    counts.swing++;
    else if (r.tier === "position") counts.position++;
    else if (r.tier === "flash") counts.bounce++; // flash counts toward bounce in dashboard stats
  }

  const lastScanned =
    allActive.length > 0
      ? allActive.reduce((latest, r) =>
          r.scannedAt > latest.scannedAt ? r : latest
        ).scannedAt.toISOString()
      : null;

  const topDeals = allActive.slice(0, 6).map(formatOpportunity);

  res.json({
    totalOpportunities: allActive.length,
    byTier: {
      bounce:   counts.bounce,
      swing:    counts.swing,
      position: counts.position,
    },
    lastScanned,
    watchlistSize: Object.keys(DISCOUNT_WATCHLIST).length,
    topDeals,
  });
});

// ─── Market Pulse ─────────────────────────────────────────────────────────────
// Returns SPY + QQQ daily context + bars for the FlashPulseHeader chart.
// Cached 5 min server-side; safe to poll every minute from the frontend.
router.get("/discount-options/market-pulse", async (_req, res) => {
  try {
    const data = await fetchMarketPulse();
    res.json(data);
  } catch (err) {
    console.error("[market-pulse]", err);
    res.status(500).json({ error: "Failed to fetch market pulse" });
  }
});

// ─── Flush Discounts Board ────────────────────────────────────────────────────
// Live SPY/QQQ call chain: 7–35 DTE, $0.20–$8.00 premiums, liquid only.
// Cached 2 min server-side.
router.get("/discount-options/flush-board", async (_req, res) => {
  try {
    const data = await fetchFlushBoard();
    res.json(data);
  } catch (err) {
    console.error("[flush-board]", err);
    res.status(500).json({ error: "Failed to fetch flush board" });
  }
});

export default router;
