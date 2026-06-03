import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { eq, desc, and } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import {
  GetTickerDetailParams,
  GetTickerCandlesParams,
  GetAiInsightParams,
  ListSignalsQueryParams,
} from "@workspace/api-zod";
import { fetch30mBars, fetchLastQuote } from "../../lib/polygon";
import { computeIndicators, detectCurrentSignal, runBacktest } from "../../lib/strategy";
import {
  WATCHLIST,
  getTickerConfig,
  calculateTier,
} from "../../lib/tickers";
import { generateInsight } from "../../lib/gemini";
import { buildOptionRecommendation } from "../../lib/options";

const router: IRouter = Router();

function getSignalStatus(isSignal: boolean, isSetupWarning: boolean): "active" | "watching" | "none" {
  if (isSignal) return "active";
  if (isSetupWarning) return "watching";
  return "none";
}

async function buildTickerStatus(symbol: string) {
  const config = getTickerConfig(symbol);
  const candles = await fetch30mBars(symbol, 150);
  const lastQuote = await fetchLastQuote(symbol);

  const signal = detectCurrentSignal(candles, config);
  const signalStatus = getSignalStatus(signal.isSignal, signal.isSetupWarning);

  const storedSignals = await db
    .select()
    .from(signalsTable)
    .where(and(eq(signalsTable.symbol, symbol)))
    .orderBy(desc(signalsTable.entryTime))
    .limit(100);

  const completedSignals = storedSignals.filter((s) => s.status === "won" || s.status === "lost");
  const wins = completedSignals.filter((s) => s.status === "won").length;
  const losses = completedSignals.filter((s) => s.status === "lost").length;
  const totalTrades = wins + losses;
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const { tier, tierName } = calculateTier(winRate, totalTrades);

  return {
    symbol,
    name: config.name,
    tier,
    tierName,
    winRate,
    totalTrades,
    wins,
    losses,
    signalStatus,
    rsi: signal.currentRsi,
    lastPrice: lastQuote?.price ?? (candles[candles.length - 1]?.close ?? 0),
    changePercent: lastQuote?.changePercent ?? 0,
    entryPrice: signal.isSignal ? signal.entryPrice : null,
    stopLoss: signal.isSignal ? signal.stopLoss : null,
    takeProfit: signal.isSignal ? signal.takeProfit : null,
    signalTime: null as string | null,
    setupWarning: signal.isSetupWarning,
  };
}

router.get("/snapback/tickers", async (req, res): Promise<void> => {
  req.log.info("Listing all tickers");
  const results = await Promise.all(WATCHLIST.map(buildTickerStatus));
  res.json(results);
});

router.get("/snapback/tickers/:symbol", async (req, res): Promise<void> => {
  const params = GetTickerDetailParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const { symbol } = params.data;
  const config = getTickerConfig(symbol);
  const status = await buildTickerStatus(symbol);

  const recentSignals = await db
    .select()
    .from(signalsTable)
    .where(eq(signalsTable.symbol, symbol))
    .orderBy(desc(signalsTable.entryTime))
    .limit(20);

  const candles = await fetch30mBars(symbol, 150);
  const lastPrice = candles[candles.length - 1]?.close ?? 0;

  const signalsWithProgress = recentSignals.map((s) => ({
    ...s,
    id: s.id,
    entryTime: s.entryTime.toISOString(),
    exitTime: s.exitTime?.toISOString() ?? null,
    currentPrice: s.status === "active" ? lastPrice : s.exitPrice,
    progressPercent:
      s.status === "active" && lastPrice && s.entryPrice
        ? Math.min(
            100,
            Math.max(
              0,
              ((lastPrice - s.entryPrice) / (s.takeProfit - s.entryPrice)) * 100
            )
          )
        : null,
    tierName: s.tierName,
  }));

  const optionSignal =
    status.signalStatus === "active" && status.entryPrice && status.takeProfit
      ? await buildOptionRecommendation(symbol, status.lastPrice, status.takeProfit)
      : null;

  res.json({
    ...status,
    optionSignal,
    config: {
      rsiPeriod: config.rsiPeriod,
      oversoldLevel: config.oversoldLevel,
      takeProfitPct: config.takeProfitPct,
      stopLossPct: config.stopLossPct,
    },
    recentSignals: signalsWithProgress,
  });
});

router.get("/snapback/tickers/:symbol/candles", async (req, res): Promise<void> => {
  const params = GetTickerCandlesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const { symbol } = params.data;
  const config = getTickerConfig(symbol);
  const candles = await fetch30mBars(symbol, 100);
  const computed = computeIndicators(candles, config);

  const result = computed.map((c) => ({
    time: c.time.toISOString(),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
    rsi: c.rsi,
    isSignalBar: c.isSignalBar,
    entryPrice: c.entryPrice,
    stopLoss: c.stopLoss,
    takeProfit: c.takeProfit,
  }));

  res.json(result);
});

router.get("/snapback/signals", async (req, res): Promise<void> => {
  const query = ListSignalsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { status, limit = 50 } = query.data;

  const conditions = [];
  if (status) conditions.push(eq(signalsTable.status, status));

  const rows = conditions.length > 0
    ? await db.select().from(signalsTable).where(and(...conditions)).orderBy(desc(signalsTable.entryTime)).limit(limit)
    : await db.select().from(signalsTable).orderBy(desc(signalsTable.entryTime)).limit(limit);

  const candles30mCache: Record<string, number> = {};
  const pricePromises = [...new Set(rows.filter((r) => r.status === "active").map((r) => r.symbol))].map(
    async (sym) => {
      const q = await fetchLastQuote(sym);
      if (q) candles30mCache[sym] = q.price;
    }
  );
  await Promise.all(pricePromises);

  const result = rows.map((s) => {
    const currentPrice = s.status === "active" ? (candles30mCache[s.symbol] ?? null) : s.exitPrice;
    const progressPercent =
      s.status === "active" && currentPrice && s.entryPrice
        ? Math.min(100, Math.max(0, ((currentPrice - s.entryPrice) / (s.takeProfit - s.entryPrice)) * 100))
        : null;
    return {
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice,
      progressPercent,
    };
  });

  res.json(result);
});

router.get("/snapback/signals/hot", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(and(eq(signalsTable.status, "active")))
    .orderBy(desc(signalsTable.tier))
    .limit(10);

  const priceCache: Record<string, number> = {};
  await Promise.all(
    [...new Set(rows.map((r) => r.symbol))].map(async (sym) => {
      const q = await fetchLastQuote(sym);
      if (q) priceCache[sym] = q.price;
    })
  );

  const result = rows.map((s) => {
    const currentPrice = priceCache[s.symbol] ?? null;
    const progressPercent =
      currentPrice && s.entryPrice
        ? Math.min(100, Math.max(0, ((currentPrice - s.entryPrice) / (s.takeProfit - s.entryPrice)) * 100))
        : null;
    return {
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice,
      progressPercent,
    };
  });

  res.json(result);
});

router.post("/snapback/scan", async (req, res): Promise<void> => {
  req.log.info("Running Snapback scan");
  const scannedAt = new Date();
  let newSignals = 0;

  const results = await Promise.allSettled(
    WATCHLIST.map(async (symbol) => {
      const config = getTickerConfig(symbol);
      const candles = await fetch30mBars(symbol, 150);
      if (candles.length < config.rsiPeriod + 2) return null;

      const signal = detectCurrentSignal(candles, config);
      if (!signal.isSignal) return null;

      const existing = await db
        .select()
        .from(signalsTable)
        .where(and(eq(signalsTable.symbol, symbol), eq(signalsTable.status, "active")))
        .limit(1);

      if (existing.length > 0) return null;

      const storedSignals = await db
        .select()
        .from(signalsTable)
        .where(eq(signalsTable.symbol, symbol));

      const completed = storedSignals.filter((s) => s.status === "won" || s.status === "lost");
      const wins = completed.filter((s) => s.status === "won").length;
      const totalTrades = completed.length;
      const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
      const { tier, tierName } = calculateTier(winRate, totalTrades);

      const id = `${symbol}_${Date.now()}`;
      const lastCandle = candles[candles.length - 1];

      await db.insert(signalsTable).values({
        id,
        symbol,
        entryPrice: signal.entryPrice,
        stopLoss: signal.stopLoss,
        takeProfit: signal.takeProfit,
        entryTime: lastCandle.time,
        status: "active",
        rsiAtEntry: signal.rsiAtEntry,
        tier,
        tierName,
      });

      newSignals++;
      return id;
    })
  );

  await updateActiveSignals();

  const newSignalRows = await db
    .select()
    .from(signalsTable)
    .where(eq(signalsTable.status, "active"))
    .orderBy(desc(signalsTable.entryTime))
    .limit(20);

  res.json({
    scannedAt: scannedAt.toISOString(),
    newSignals,
    totalScanned: WATCHLIST.length,
    signals: newSignalRows.map((s) => ({
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice: null,
      progressPercent: null,
    })),
  });
});

async function updateActiveSignals() {
  const activeSignals = await db
    .select()
    .from(signalsTable)
    .where(eq(signalsTable.status, "active"));

  await Promise.allSettled(
    activeSignals.map(async (signal) => {
      const quote = await fetchLastQuote(signal.symbol);
      if (!quote) return;

      const price = quote.price;
      const hitTP = price >= signal.takeProfit;
      const hitSL = price <= signal.stopLoss;

      if (hitTP || hitSL) {
        const exitPrice = hitTP ? signal.takeProfit : signal.stopLoss;
        const pnlPercent = ((exitPrice - signal.entryPrice) / signal.entryPrice) * 100;
        await db
          .update(signalsTable)
          .set({
            status: hitTP ? "won" : "lost",
            exitTime: new Date(),
            exitPrice,
            pnlPercent,
          })
          .where(eq(signalsTable.id, signal.id));
      } else {
        await db
          .update(signalsTable)
          .set({ currentPrice: price })
          .where(eq(signalsTable.id, signal.id));
      }
    })
  );
}

router.get("/snapback/dashboard", async (req, res): Promise<void> => {
  const allSignals = await db.select().from(signalsTable).orderBy(desc(signalsTable.entryTime));
  const completed = allSignals.filter((s) => s.status === "won" || s.status === "lost");
  const wins = completed.filter((s) => s.status === "won").length;
  const overallWinRate = completed.length > 0 ? (wins / completed.length) * 100 : 0;
  const activeSignals = allSignals.filter((s) => s.status === "active").length;
  const hotSetups = allSignals.filter((s) => s.status === "active" && s.tier >= 4).length;
  const recentActivity = allSignals.slice(0, 10);

  const topTickerSymbols = [...new Set(
    allSignals.filter((s) => s.status === "active" && s.tier >= 3).map((s) => s.symbol)
  )].slice(0, 5);

  const topTickers = await Promise.all(topTickerSymbols.map(buildTickerStatus));

  res.json({
    overallWinRate,
    totalTrades: completed.length,
    activeSignals,
    hotSetups,
    topTickers,
    recentActivity: recentActivity.map((s) => ({
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice: null,
      progressPercent: null,
    })),
    lastScanned: new Date().toISOString(),
  });
});

router.get("/snapback/ai-insight/:symbol", async (req, res): Promise<void> => {
  const params = GetAiInsightParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const { symbol } = params.data;
  const config = getTickerConfig(symbol);
  const candles = await fetch30mBars(symbol, 80);
  const signal = detectCurrentSignal(candles, config);

  const storedSignals = await db.select().from(signalsTable).where(eq(signalsTable.symbol, symbol));
  const completed = storedSignals.filter((s) => s.status === "won" || s.status === "lost");
  const wins = completed.filter((s) => s.status === "won").length;
  const winRate = completed.length > 0 ? (wins / completed.length) * 100 : 0;
  const { tierName } = calculateTier(winRate, completed.length);

  const signalStatus = getSignalStatus(signal.isSignal, signal.isSetupWarning);

  const insight = await generateInsight(
    symbol,
    winRate,
    completed.length,
    tierName,
    signal.currentRsi,
    config,
    signalStatus
  );

  res.json({
    symbol,
    insight,
    generatedAt: new Date().toISOString(),
  });
});

export default router;
