import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { eq, desc, and, gte } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import {
  GetTickerDetailParams,
  GetTickerCandlesParams,
  GetAiInsightParams,
  ListSignalsQueryParams,
} from "@workspace/api-zod";
import { fetch30mBars, fetch15mBars, fetchLastQuote } from "../../lib/polygon";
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

  // Auto-close this ticker's active signal if TP/SL was hit — runs on every page view.
  await updateActiveSignals(symbol);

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

  const activeSignal = recentSignals.find((s) => s.status === "active");

  // DB is the source of truth for active trades. The live re-computation (status.*) only knows
  // about signals it can re-detect from current candles — if the trade was entered earlier and
  // the stock has since moved, the algorithm won't re-fire it. Always prefer the DB record.
  const effectiveSignalStatus = activeSignal ? "active" : status.signalStatus;
  const effectiveEntryPrice = activeSignal?.entryPrice ?? status.entryPrice;
  const effectiveStopLoss = activeSignal?.stopLoss ?? status.stopLoss;
  const effectiveTakeProfit = activeSignal?.takeProfit ?? status.takeProfit;

  // Pass the signal's stock entry price so buildOptionRecommendation can
  // delta-backfill what the option was worth when the signal fired.
  // Priority: DB-stored optionEntryPrice > delta backfill from DB entryPrice > live-detected entryPrice
  const stockEntryPriceForBackfill =
    activeSignal?.optionEntryPrice != null
      ? undefined                                                    // DB value covers it — skip backfill
      : (activeSignal?.entryPrice ?? status.entryPrice ?? undefined); // DB entry or live-detected entry

  const builtOptionSignal =
    effectiveSignalStatus === "active" && effectiveEntryPrice && effectiveTakeProfit
      ? await buildOptionRecommendation(symbol, status.lastPrice, effectiveTakeProfit, stockEntryPriceForBackfill)
      : null;

  const optionSignal = builtOptionSignal
    ? {
        ...builtOptionSignal,
        // Prefer DB-stored entry (exact price at scan time) over delta backfill
        optionEntryPrice: activeSignal?.optionEntryPrice ?? builtOptionSignal.optionEntryPrice ?? null,
      }
    : null;

  res.json({
    ...status,
    signalStatus: effectiveSignalStatus,
    entryPrice: effectiveEntryPrice,
    stopLoss: effectiveStopLoss,
    takeProfit: effectiveTakeProfit,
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

  // Use 15m bars for chart display — more granular and better for entry candle visibility.
  // Strategy RSI still uses 30m bars on the backend; this is display-only.
  const candles = await fetch15mBars(symbol, 200);

  // Double the RSI period so 15m bars cover an equivalent time window to the 30m strategy RSI.
  const chartConfig = { ...config, rsiPeriod: config.rsiPeriod * 2 };
  const computed = computeIndicators(candles, chartConfig);

  const result = computed.map((c) => ({
    time: c.time.toISOString(),
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
    rsi: c.rsi,
    // Strip per-candle signal annotations — 15m bars are for display only.
    // The DB-stored active signal is the source of truth for entry/TP/SL markers.
    isSignalBar: false,
    entryPrice: null,
    stopLoss: null,
    takeProfit: null,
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

  // Live-fetch prices for any active signals so current price is never stale.
  const activeSymbols = [...new Set(rows.filter((r) => r.status === "active").map((r) => r.symbol))];
  const priceCache: Record<string, number> = {};
  if (activeSymbols.length > 0) {
    await Promise.allSettled(
      activeSymbols.map(async (sym) => {
        const q = await fetchLastQuote(sym);
        if (q) priceCache[sym] = q.price;
      })
    );
  }

  const result = rows.map((s) => {
    const currentPrice =
      s.status === "active"
        ? (priceCache[s.symbol] ?? s.currentPrice ?? null)
        : s.exitPrice;
    const progressPercent =
      s.status === "active" && currentPrice && s.entryPrice
        ? Math.min(100, Math.max(0, ((currentPrice - s.entryPrice) / (s.takeProfit - s.entryPrice)) * 100))
        : null;
    const pnlPercent =
      s.status === "active" && currentPrice && s.entryPrice
        ? ((currentPrice - s.entryPrice) / s.entryPrice) * 100
        : s.pnlPercent ?? null;
    return {
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice,
      progressPercent,
      pnlPercent,
    };
  });

  res.json(result);
});

router.get("/snapback/signals/hot", async (req, res): Promise<void> => {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const rows = await db
    .select()
    .from(signalsTable)
    .where(and(eq(signalsTable.status, "active"), gte(signalsTable.entryTime, since24h)))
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

      if (existing.length > 0) {
        // Backfill the candle snapshot if the existing active signal doesn't have one yet.
        // This handles signals stored before the candleSnapshot column was added.
        if (!existing[0].candleSnapshot) {
          const snapPayload = candles.map((c) => ({
            t: c.time.toISOString(), o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume,
          }));
          await db.update(signalsTable)
            .set({ candleSnapshot: JSON.stringify(snapPayload) })
            .where(eq(signalsTable.id, existing[0].id));
        }
        return null;
      }

      // Also skip if we already processed this exact candle (same entryTime) regardless of outcome —
      // prevents re-firing on the same bar after a fast TP/SL hit.
      const lastCandle = candles[candles.length - 1];
      const sameCandle = await db
        .select()
        .from(signalsTable)
        .where(and(eq(signalsTable.symbol, symbol), eq(signalsTable.entryTime, lastCandle.time)))
        .limit(1);

      if (sameCandle.length > 0) return null;

      // Phantom-win guard: if the intraday high has already reached or exceeded
      // the take-profit level, the move is over — skip creating the signal.
      // Entering now would be chasing a completed move and produce an instant
      // "won" record that was never a real trade opportunity.
      const liveQuote = await fetchLastQuote(symbol);
      if (liveQuote && liveQuote.dayHigh >= signal.takeProfit) {
        req.log.info({ symbol, dayHigh: liveQuote.dayHigh, takeProfit: signal.takeProfit },
          "Skipping stale signal — TP already hit intraday");
        return null;
      }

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

      // Serialize candle snapshot at scan time — Polygon may not return these
      // bars later (free/starter plan data lag), so we preserve them in the DB
      // so the chart can always display the entry candle correctly.
      const snapshotPayload = candles.map((c) => ({
        t: c.time.toISOString(),
        o: c.open,
        h: c.high,
        l: c.low,
        c: c.close,
        v: c.volume,
      }));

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
        candleSnapshot: JSON.stringify(snapshotPayload),
      });

      // Record option price at the moment the signal fires — becomes our cost basis
      try {
        const optRec = await buildOptionRecommendation(symbol, signal.entryPrice, signal.takeProfit);
        if (optRec?.estimatedCurrentPrice) {
          await db
            .update(signalsTable)
            .set({ optionEntryPrice: optRec.estimatedCurrentPrice })
            .where(eq(signalsTable.id, id));
        }
      } catch {
        // Non-fatal — option entry price is optional
      }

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

async function updateActiveSignals(filterSymbol?: string) {
  const activeSignals = await db
    .select()
    .from(signalsTable)
    .where(
      filterSymbol
        ? and(eq(signalsTable.status, "active"), eq(signalsTable.symbol, filterSymbol))
        : eq(signalsTable.status, "active")
    );

  await Promise.allSettled(
    activeSignals.map(async (signal) => {
      const quote = await fetchLastQuote(signal.symbol);
      if (!quote) return;

      const { price, dayHigh, dayLow } = quote;

      // Use intraday high/low to detect whether TP or SL was touched at any point
      // during today's session — not just the current (possibly pulled-back) price.
      const hitTP = dayHigh >= signal.takeProfit;
      const hitSL = dayLow <= signal.stopLoss;

      if (hitTP || hitSL) {
        // If both triggered, TP wins (optimistic — price had to cross entry first).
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
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const hotSetups = allSignals.filter(
    (s) => s.status === "active" && s.entryTime >= since24h
  ).length;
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

router.get("/snapback/market-regime", async (req, res): Promise<void> => {
  // 500 bars ≈ 38 trading days of 30-min data — enough for meaningful trend context
  const candles = await fetch30mBars("SPY", 500);
  const config = getTickerConfig("SPY");
  const computed = computeIndicators(candles, config);

  if (computed.length < 55) {
    res.json({
      regime: "unknown",
      snapbackScore: 50,
      spyRsi: 50,
      spyChangePercent: 0,
      pullbackPct: 0,
      sma20: 0,
      sma50: 0,
      currentPrice: 0,
      description: "Insufficient data for regime analysis",
    });
    return;
  }

  const closes = computed.map((c) => c.close);
  const current = closes[closes.length - 1];

  // 20-day equivalent SMA: 20 days × 13 bars/day ≈ 260 bars
  const bars20d = Math.min(260, closes.length);
  const sma20 = closes.slice(-bars20d).reduce((a, b) => a + b, 0) / bars20d;
  // 50-day equivalent: use all available bars up to 500 as a proxy
  const bars50d = Math.min(500, closes.length);
  const sma50 = closes.slice(-bars50d).reduce((a, b) => a + b, 0) / bars50d;

  // Pullback from 38-day high — primary regime driver
  const recentHigh = Math.max(...closes);
  const pullbackPct = ((recentHigh - current) / recentHigh) * 100;

  const currentRsi = computed[computed.length - 1].rsi;

  // Regime based on pullback from multi-week high, not intraday SMA noise
  // "prime" = healthy dip in an uptrend — the sweet spot for this strategy
  let regime: "extended" | "prime" | "deep" | "downtrend";
  if (pullbackPct < 2) {
    regime = "extended";   // Near highs, few setups
  } else if (pullbackPct < 8) {
    regime = "prime";      // Healthy pullback — ideal conditions
  } else if (pullbackPct < 18) {
    regime = "deep";       // Significant drawdown, elevated risk
  } else {
    regime = "downtrend";  // True bear territory (18%+ off highs)
  }

  // Higher score = more oversold = more prime setup potential
  const rsiScore = Math.max(0, Math.min(100, (65 - currentRsi) * 2.0));
  const pullbackScore = Math.min(50, pullbackPct * 5);
  const snapbackScore = Math.round(Math.min(100, Math.max(0, rsiScore * 0.65 + pullbackScore * 0.35)));

  const refIdx = Math.max(0, closes.length - 14);
  const spyChangePercent = ((current - closes[refIdx]) / closes[refIdx]) * 100;

  let description: string;
  if (regime === "extended" && snapbackScore < 25) {
    description = "SPY near all-time highs — wait for a pullback before loading setups.";
  } else if (regime === "extended") {
    description = "Market extended but Dip Index cooling — early pullback possible, watch closely.";
  } else if (regime === "prime" && snapbackScore >= 60) {
    description = "Prime conditions — healthy dip with oversold readings. High-conviction setups.";
  } else if (regime === "prime") {
    description = "Uptrend pullback in progress — prime zone for dip entries across the watchlist.";
  } else if (regime === "deep" && snapbackScore >= 65) {
    description = "Deep pullback, deeply oversold — aggressive entries possible for high-conviction names.";
  } else if (regime === "deep") {
    description = "Significant drawdown — be selective, focus on strongest tickers only.";
  } else {
    description = "Major downtrend — reduce size, only trade the highest-tier setups.";
  }

  res.json({
    regime,
    snapbackScore,
    spyRsi: parseFloat(currentRsi.toFixed(1)),
    spyChangePercent: parseFloat(spyChangePercent.toFixed(2)),
    pullbackPct: parseFloat(pullbackPct.toFixed(2)),
    sma20: parseFloat(sma20.toFixed(2)),
    sma50: parseFloat(sma50.toFixed(2)),
    currentPrice: parseFloat(current.toFixed(2)),
    description,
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
