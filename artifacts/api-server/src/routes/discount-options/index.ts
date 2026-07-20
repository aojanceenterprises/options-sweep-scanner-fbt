import { Router, type IRouter } from "express";
import { desc, eq, and, isNotNull } from "drizzle-orm";
import { db, optionDiscountsTable } from "@workspace/db";
import { z } from "zod";
import { runDiscountScan, fetchOptionHistory, DISCOUNT_WATCHLIST } from "../../lib/discount-scanner";

const router: IRouter = Router();

const TierEnum = z.enum(["yolo", "weekend", "black-friday", "black-friday-plus", "short-dated"]);

// ─── GET /discount-options/opportunities ─────────────────────────────────────

router.get("/discount-options/opportunities", async (req, res): Promise<void> => {
  const tierRaw = req.query.tier as string | undefined;
  const symbolRaw = req.query.symbol as string | undefined;

  const tier = tierRaw ? TierEnum.safeParse(tierRaw) : null;
  if (tier && !tier.success) {
    res.status(400).json({ error: "Invalid tier. Must be weekend, black-friday, black-friday-plus, or short-dated." });
    return;
  }

  const conditions = [eq(optionDiscountsTable.isActive, true)];
  if (tier?.data) conditions.push(eq(optionDiscountsTable.tier, tier.data));
  if (symbolRaw) conditions.push(eq(optionDiscountsTable.symbol, symbolRaw.toUpperCase()));

  const rows = await db
    .select()
    .from(optionDiscountsTable)
    .where(and(...conditions))
    .orderBy(desc(optionDiscountsTable.discountPct));

  res.json(
    rows.map((r) => ({
      id: r.id,
      symbol: r.symbol,
      companyName: r.companyName,
      contractTicker: r.contractTicker,
      strike: r.strike,
      expiry: r.expiry,
      optionType: r.optionType,
      peakPrice: r.peakPrice,
      peakDate: r.peakDate,
      currentPrice: r.currentPrice,
      discountPct: r.discountPct,
      tier: r.tier,
      underlyingPrice: r.underlyingPrice,
      openInterest: r.openInterest ?? null,
      dayVolume: r.dayVolume ?? null,
      dte: r.dte,
      triggerDate: r.triggerDate ?? null,
      triggerPrice: r.triggerPrice ?? null,
      underlyingPctOffLow: r.underlyingPctOffLow ?? null,
      underlyingTrend: r.underlyingTrend ?? null,
      underlyingRecentDrop: r.underlyingRecentDrop ?? false,
      scannedAt: r.scannedAt.toISOString(),
    }))
  );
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

  const todayMs = Date.now();
  const dte = Math.round((new Date(row.expiry).getTime() - todayMs) / 86400000);

  res.json({
    id: row.id,
    symbol: row.symbol,
    contractTicker: row.contractTicker,
    strike: row.strike,
    expiry: row.expiry,
    peakPrice: row.peakPrice,
    peakDate: row.peakDate,
    currentPrice: row.currentPrice,
    discountPct: row.discountPct,
    tier: row.tier,
    underlyingPrice: row.underlyingPrice,
    underlyingPctOffLow: row.underlyingPctOffLow ?? null,
    underlyingTrend: row.underlyingTrend ?? null,
    underlyingRecentDrop: row.underlyingRecentDrop ?? false,
    dte,
    triggerDate: row.triggerDate ?? null,
    triggerPrice: row.triggerPrice ?? null,
    bars: history?.bars ?? [],
  });
});

// ─── POST /discount-options/scan ─────────────────────────────────────────────

router.post("/discount-options/scan", async (req, res): Promise<void> => {
  req.log.info("Discount options scan triggered");
  try {
    const result = await runDiscountScan();
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Discount scan failed");
    res.status(500).json({ error: "Scan failed" });
  }
});

// ─── GET /discount-options/dashboard ─────────────────────────────────────────

router.get("/discount-options/dashboard", async (req, res): Promise<void> => {
  const allActive = await db
    .select()
    .from(optionDiscountsTable)
    .where(eq(optionDiscountsTable.isActive, true))
    .orderBy(desc(optionDiscountsTable.discountPct));

  const counts = { yolo: 0, weekend: 0, "black-friday": 0, "black-friday-plus": 0, "short-dated": 0 };
  for (const r of allActive) {
    if (r.tier === "yolo") counts.yolo++;
    else if (r.tier === "weekend") counts.weekend++;
    else if (r.tier === "black-friday") counts["black-friday"]++;
    else if (r.tier === "black-friday-plus") counts["black-friday-plus"]++;
    else if (r.tier === "short-dated") counts["short-dated"]++;
  }

  const lastScanned =
    allActive.length > 0
      ? allActive.reduce((latest, r) =>
          r.scannedAt > latest.scannedAt ? r : latest
        ).scannedAt.toISOString()
      : null;

  const topDeals = allActive.slice(0, 6).map((r) => ({
    id: r.id,
    symbol: r.symbol,
    companyName: r.companyName,
    contractTicker: r.contractTicker,
    strike: r.strike,
    expiry: r.expiry,
    optionType: r.optionType,
    peakPrice: r.peakPrice,
    peakDate: r.peakDate,
    currentPrice: r.currentPrice,
    discountPct: r.discountPct,
    tier: r.tier,
    underlyingPrice: r.underlyingPrice,
    openInterest: r.openInterest ?? null,
    dayVolume: r.dayVolume ?? null,
    dte: r.dte,
    triggerDate: r.triggerDate ?? null,
    triggerPrice: r.triggerPrice ?? null,
    underlyingPctOffLow: r.underlyingPctOffLow ?? null,
    underlyingTrend: r.underlyingTrend ?? null,
    scannedAt: r.scannedAt.toISOString(),
  }));

  res.json({
    totalOpportunities: allActive.length,
    byTier: {
      yolo: counts.yolo,
      weekend: counts.weekend,
      blackFriday: counts["black-friday"],
      blackFridayPlus: counts["black-friday-plus"],
      shortDated: counts["short-dated"],
    },
    lastScanned,
    watchlistSize: Object.keys(DISCOUNT_WATCHLIST).length,
    topDeals,
  });
});

export default router;
