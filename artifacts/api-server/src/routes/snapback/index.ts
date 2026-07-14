import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { eq, desc, and, gte, ne, or, notInArray, count } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import {
  GetTickerDetailParams,
  GetTickerCandlesParams,
  GetAiInsightParams,
  ListSignalsQueryParams,
} from "@workspace/api-zod";
import { z } from "zod";
import { fetch30mBars, fetch15mBars, fetchLastQuote, fetch30mBarsRange, fetchBarsRange } from "../../lib/polygon";
import type { RawCandle } from "../../lib/polygon";
import { computeIndicators, detectCurrentSignal, runBacktest } from "../../lib/strategy";
import {
  WATCHLIST,
  NO_SEED_TICKERS,
  getTickerConfig,
  getFullWatchlist,
  getFullTickerConfig,
  calculateTier,
} from "../../lib/tickers";
import { generateInsight, generateEmbedOverview } from "../../lib/gemini";
import {
  buildLockedOptionView,
  buildStandardOptionViewLive,
  lockRealOptionMeta,
  fetchRealOptionExitPrice,
  hasStoredOption,
  type OptionSignal,
} from "../../lib/options";
import { runScan, updateActiveSignals, reconcileLiveSignals, freshSignalSince } from "../../lib/scanner";
import { sendSignalAlert, sendTradeCloseAlert } from "../../lib/telegram";
import { alertsTable } from "@workspace/db";

const router: IRouter = Router();

// ─── Validators for new POST body endpoints ───────────────────────────────────

const BacktestSimulateBody = z.object({
  symbol: z.string(),
  rsiPeriod: z.number().int().min(2).max(200),
  oversoldLevel: z.number().min(10).max(80),
  bigDipperLevel: z.number().min(10).max(80).optional(),
  takeProfitPct: z.number().min(0.5).max(50),
  stopLossPct: z.number().min(0.5).max(50),
  months: z.number().int().min(1).max(24),
});

const BacktestRunBody = z.object({
  months: z.number().int().min(1).max(24).default(6),
  force: z.boolean().default(false),
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getSignalStatus(isSignal: boolean, isSetupWarning: boolean): "active" | "watching" | "none" {
  if (isSignal) return "active";
  if (isSetupWarning) return "watching";
  return "none";
}

async function buildTickerStatus(symbol: string) {
  const config = await getFullTickerConfig(symbol);
  const candles = await fetch30mBars(symbol, 150);
  const lastQuote = await fetchLastQuote(symbol);

  const signal = detectCurrentSignal(candles, config);

  // Always fetch both live and backtest stats in parallel
  const [storedSignals, btSignals] = await Promise.all([
    db.select().from(signalsTable)
      .where(and(eq(signalsTable.symbol, symbol), ne(signalsTable.source, "backtest")))
      .orderBy(desc(signalsTable.entryTime))
      .limit(100),
    db.select().from(signalsTable)
      .where(and(eq(signalsTable.symbol, symbol), eq(signalsTable.source, "backtest"))),
  ]);

  // SL cooldown: if this ticker's last live close was a stop-loss within 2h,
  // suppress the live "active" status so the UI matches what the scanner does.
  const SL_COOLDOWN_MS = 2 * 60 * 60 * 1000;
  const recentLostSignal = storedSignals.find(
    (s) =>
      s.status === "lost" &&
      s.exitTime !== null &&
      Date.now() - new Date(s.exitTime).getTime() < SL_COOLDOWN_MS
  );
  const inSlCooldown = recentLostSignal !== undefined;

  // Derive signal status — suppressed to "none" during SL cooldown
  const signalStatus = inSlCooldown
    ? "none"
    : getSignalStatus(signal.isSignal, signal.isSetupWarning);

  const completedSignals = storedSignals.filter((s) => s.status === "won" || s.status === "lost");
  const liveWins = completedSignals.filter((s) => s.status === "won").length;
  const liveLosses = completedSignals.filter((s) => s.status === "lost").length;
  const liveTrades = liveWins + liveLosses;

  const btCompleted = btSignals.filter((s) => s.status === "won" || s.status === "lost");
  const btWins = btCompleted.filter((s) => s.status === "won").length;
  const btLosses = btCompleted.filter((s) => s.status === "lost").length;
  const btTrades = btWins + btLosses;
  const btWinRate = btTrades > 0 ? (btWins / btTrades) * 100 : 0;

  // Tier/WR: prefer live only once it has enough completed trades to earn a tier
  // above Coiled (calculateTier needs ≥5); otherwise fall back to backtest so a
  // thin live sample doesn't collapse a strong ticker to Coiled.
  let wins = liveWins, losses = liveLosses, totalTrades = liveTrades;
  if (totalTrades < 5 && btTrades >= 5) {
    wins = btWins; losses = btLosses; totalTrades = btTrades;
  }

  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
  const { tier, tierName } = calculateTier(winRate, totalTrades);

  return {
    symbol,
    name: config.name,
    tier,
    tierName,
    winRate,
    totalTrades,
    btWinRate,
    btTrades,
    wins,
    losses,
    signalStatus,
    rsi: signal.currentRsi,
    lastPrice: lastQuote?.price ?? (candles[candles.length - 1]?.close ?? 0),
    changePercent: lastQuote?.changePercent ?? 0,
    entryPrice: (!inSlCooldown && signal.isSignal) ? signal.entryPrice : null,
    stopLoss: (!inSlCooldown && signal.isSignal) ? signal.stopLoss : null,
    takeProfit: (!inSlCooldown && signal.isSignal) ? signal.takeProfit : null,
    signalTime: null as string | null,
    setupWarning: !inSlCooldown && signal.isSetupWarning,
    littleDipForming: !inSlCooldown && signal.isLittleDipForming,
    averageDown: !inSlCooldown && signal.isAverageDown,
    signalType: inSlCooldown ? null : signal.signalType,
  };
}

// ─── Ticker cache (avoids Polygon rate-limit timeouts on 63-ticker parallel fetch) ─

type TickerStatus = Awaited<ReturnType<typeof buildTickerStatus>>;

let _tickerCache: TickerStatus[] = [];
let _tickerCacheMs = 0;
let _tickerCachePromise: Promise<void> | null = null;
const TICKER_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes
const TICKER_BATCH_SIZE = 12;

async function _refreshTickerCache(): Promise<void> {
  if (_tickerCachePromise) return _tickerCachePromise;
  _tickerCachePromise = (async () => {
    const watchlist = await getFullWatchlist();
    const results: TickerStatus[] = [];
    for (let i = 0; i < watchlist.length; i += TICKER_BATCH_SIZE) {
      const batch = watchlist.slice(i, i + TICKER_BATCH_SIZE);
      const settled = await Promise.allSettled(batch.map(buildTickerStatus));
      for (const r of settled) {
        if (r.status === "fulfilled") results.push(r.value);
      }
    }
    _tickerCache = results;
    _tickerCacheMs = Date.now();
  })().finally(() => { _tickerCachePromise = null; });
  return _tickerCachePromise;
}

// Warm the cache immediately on startup (runs in background)
_refreshTickerCache().catch(() => {});

// ─── Routes ───────────────────────────────────────────────────────────────────

router.get("/snapback/tickers", async (req, res): Promise<void> => {
  req.log.info("Listing all tickers");
  if (_tickerCache.length === 0) {
    // Cold start — must wait for first fetch
    await _refreshTickerCache();
  } else if (Date.now() - _tickerCacheMs > TICKER_CACHE_TTL_MS) {
    // Stale — serve cached immediately, refresh in background
    _refreshTickerCache().catch(() => {});
  }
  res.json(_tickerCache);
});

router.get("/snapback/tickers/:symbol", async (req, res): Promise<void> => {
  const params = GetTickerDetailParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const { symbol } = params.data;
  const config = await getFullTickerConfig(symbol);

  // Auto-close this ticker's active signal if TP/SL was hit — runs on every page view.
  await updateActiveSignals(req.log, symbol);

  const status = await buildTickerStatus(symbol);

  const [liveSignals, backtestSignals] = await Promise.all([
    db.select().from(signalsTable)
      .where(and(eq(signalsTable.symbol, symbol), ne(signalsTable.source, "backtest")))
      .orderBy(desc(signalsTable.entryTime))
      .limit(20),
    db.select().from(signalsTable)
      .where(and(eq(signalsTable.symbol, symbol), eq(signalsTable.source, "backtest")))
      .orderBy(desc(signalsTable.entryTime))
      .limit(100),
  ]);

  // Merge: live signals first (active on top), then backtest history sorted by date
  const recentSignals = [
    ...liveSignals,
    ...backtestSignals,
  ].sort((a, b) => {
    // Active live signals always float to top
    if (a.status === "active" && b.status !== "active") return -1;
    if (b.status === "active" && a.status !== "active") return 1;
    return b.entryTime.getTime() - a.entryTime.getTime();
  });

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

  const effectiveSignalStatus = activeSignal ? "active" : status.signalStatus;
  const effectiveEntryPrice = activeSignal?.entryPrice ?? status.entryPrice;
  const effectiveStopLoss = activeSignal?.stopLoss ?? status.stopLoss;
  const effectiveTakeProfit = activeSignal?.takeProfit ?? status.takeProfit;

  // Standard option contract = single source of truth. If the active signal has
  // a LOCKED contract (persisted at fire time), render it verbatim via the shared
  // pure helper — identical to the signal card, zero Polygon calls, no drift.
  // Otherwise derive + lock it deterministically from the signal's own entry.
  let optionSignal: OptionSignal | null = null;
  if (activeSignal) {
    if (hasStoredOption(activeSignal)) {
      // Locked contract → render with REAL Polygon "now" price (live snapshot for the
      // exact contract), entry stays the stored locked value.
      optionSignal = await buildStandardOptionViewLive(
        activeSignal,
        status.lastPrice,
        activeSignal.takeProfit,
        new Date(),
        true,
        activeSignal.optionExitPrice
      );
    } else {
      // No stored contract (legacy row, or scanner couldn't persist at fire time).
      // Lock it deterministically from the signal's OWN entry (price + time) — NOT
      // the request-time price/date — fetching the REAL option entry price from
      // Polygon so the locked strike/expiry/entry match the backfill + list endpoint,
      // with zero drift.
      const meta = await lockRealOptionMeta(
        symbol,
        activeSignal.entryPrice,
        activeSignal.entryTime,
        activeSignal.optionIv
      );
      if (meta) {
        await db
          .update(signalsTable)
          .set({
            optionStrike: meta.optionStrike,
            optionExpiry: meta.optionExpiry,
            optionIv: meta.optionIv,
            optionEntryPrice: meta.optionEntryPrice,
            optionContract: meta.optionContract,
            optionDataSource: meta.optionDataSource,
            optionSpreadQuality: meta.optionSpreadQuality,
          })
          .where(eq(signalsTable.id, activeSignal.id))
          .catch(() => {});
        optionSignal = await buildStandardOptionViewLive(
          meta,
          status.lastPrice,
          activeSignal.takeProfit,
          new Date(),
          true,
          activeSignal.optionExitPrice
        );
      }
    }
  }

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
      bigDipperLevel: config.bigDipperLevel,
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
  const config = await getFullTickerConfig(symbol);

  // Find the signal that drives the chart, mirroring the frontend's selection:
  // the active live trade, else the most recent completed live trade.
  const liveSignals = await db.select().from(signalsTable)
    .where(and(eq(signalsTable.symbol, symbol), ne(signalsTable.source, "backtest")))
    .orderBy(desc(signalsTable.entryTime))
    .limit(20);
  const anchorSignal =
    liveSignals.find((s) => s.status === "active") ??
    liveSignals.find((s) => s.status === "won" || s.status === "lost") ??
    null;

  // "Full trade view": fetch every bar from the entry candle forward so the trade is always
  // visible. Bar size scales with the trade span to keep the candle count readable.
  let candles: RawCandle[] = [];
  if (anchorSignal) {
    const entryMs = anchorSignal.entryTime.getTime();
    const isClosed = anchorSignal.status === "won" || anchorSignal.status === "lost";
    // Active trades run to now; closed trades end shortly after the exit so the chart stays
    // focused on the trade itself rather than weeks of unrelated post-exit drift.
    const endMs = isClosed && anchorSignal.exitTime
      ? Math.min(Date.now(), anchorSignal.exitTime.getTime() + 2 * 86_400_000)
      : Date.now();
    const spanDays = (endMs - entryMs) / 86_400_000;

    let multiplier: number;
    let timespan: "minute" | "hour" | "day";
    let leadDays: number;
    if (spanDays <= 6)        { multiplier = 15; timespan = "minute"; leadDays = 2; }
    else if (spanDays <= 13)  { multiplier = 30; timespan = "minute"; leadDays = 3; }
    else if (spanDays <= 45)  { multiplier = 1;  timespan = "hour";   leadDays = 5; }
    else                      { multiplier = 1;  timespan = "day";    leadDays = 20; }

    const fromStr = new Date(entryMs - leadDays * 86_400_000).toISOString().slice(0, 10);
    const toStr = new Date(endMs).toISOString().slice(0, 10);
    candles = await fetchBarsRange(symbol, multiplier, timespan, fromStr, toStr);
  }

  // Fallback: no trade on record (or the ranged fetch came back empty) → recent intraday window.
  if (candles.length === 0) {
    candles = await fetch15mBars(symbol, 200);
  }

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
    isSignalBar: false,
    entryPrice: null,
    stopLoss: null,
    takeProfit: null,
  }));

  // Safety cap for pathologically long spans (e.g. a trade open for years): uniformly
  // downsample so the hand-rolled SVG chart stays responsive. Always keep the latest bar.
  // The frontend derives bar spacing from the returned data, so anchoring still works.
  const MAX_CANDLES = 800;
  let payload = result;
  if (result.length > MAX_CANDLES) {
    const step = Math.ceil(result.length / MAX_CANDLES);
    payload = result.filter((_, i) => i % step === 0);
    if (payload[payload.length - 1] !== result[result.length - 1]) {
      payload.push(result[result.length - 1]);
    }
  }

  res.json(payload);
});

router.get("/snapback/signals/content-feed", async (req, res): Promise<void> => {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [winRows, signalRows] = await Promise.all([
    db
      .select()
      .from(signalsTable)
      .where(
        and(
          eq(signalsTable.status, "won"),
          ne(signalsTable.source, "backtest"),
          gte(signalsTable.exitTime, sevenDaysAgo)
        )
      )
      .orderBy(desc(signalsTable.exitTime))
      .limit(3),
    db
      .select()
      .from(signalsTable)
      .where(
        and(
          or(eq(signalsTable.status, "active"), eq(signalsTable.status, "pending")),
          ne(signalsTable.source, "backtest"),
          gte(signalsTable.entryTime, sevenDaysAgo)
        )
      )
      .orderBy(desc(signalsTable.entryTime))
      .limit(3),
  ]);

  res.json({
    recentWins: winRows,
    recentSignals: signalRows,
    generatedAt: now.toISOString(),
  });
});

router.get("/snapback/signals", async (req, res): Promise<void> => {
  const query = ListSignalsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const { status, limit = 50 } = query.data;

  // Always exclude backtest signals from the live feed
  const conditions: ReturnType<typeof eq>[] = [ne(signalsTable.source, "backtest")];
  if (status) conditions.push(eq(signalsTable.status, status));

  // Closed feeds (won/lost) sort by MOST-RECENTLY-CLOSED first so a fresh win/loss
  // surfaces at the top even if its entry was days ago (a recently-closed trade with an
  // old entry was otherwise buried below the 50-row cap). Active/all feeds stay by entry.
  const orderCol =
    status === "won" || status === "lost" ? signalsTable.exitTime : signalsTable.entryTime;

  const rows = await db
    .select()
    .from(signalsTable)
    .where(and(...conditions))
    .orderBy(desc(orderCol))
    .limit(limit);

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

  const result = await Promise.all(rows.map(async (s) => {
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
    // "now" anchored to exit time for closed trades, now for active — entry stays
    // locked. ALL option prices are REAL Polygon: active live uses a live snapshot;
    // every closed row (live + backtest) renders the LOCKED real entry/exit purely
    // from stored values. Black-Scholes has been removed entirely.
    const asOf = s.status === "active" ? new Date() : (s.exitTime ?? new Date());
    const hasContract = s.optionStrike != null && !!s.optionExpiry;
    let optionSignal: OptionSignal | null = null;
    if (s.status === "active" && s.source !== "backtest" && hasContract) {
      // LIVE active → always render the contract: REAL Polygon "now" or an explicit
      // "unavailable" (NEVER a guessed price), consistent with the detail route. The
      // snapshot fetch happens for active rows regardless, so this adds no cost.
      optionSignal = await buildStandardOptionViewLive(
        s,
        currentPrice ?? null,
        s.takeProfit,
        asOf,
        true,
        s.optionExitPrice
      );
    } else if (hasContract) {
      // Closed (live OR backtest) → render the LOCKED real entry/exit purely from
      // stored values (no per-row Polygon fetch). Rows that never got a real price
      // render as "unavailable" (the card hides them) — NEVER Black-Scholes.
      optionSignal = buildLockedOptionView(s);
    }
    return {
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice,
      progressPercent,
      pnlPercent,
      optionSignal,
    };
  }));

  res.json(result);
});

router.get("/snapback/signals/hot", async (req, res): Promise<void> => {
  // Show currently-active setups that fired TODAY (ET). Kept in lockstep with the
  // scanner's freshness gate (freshSignalSince) so this feed matches exactly what we
  // Telegram-alert on — a setup carried forward from a prior session is a real open
  // position but is not a fresh "just fired" hot setup.
  const actionableSince = freshSignalSince();
  const rows = await db
    .select()
    .from(signalsTable)
    .where(
      and(
        eq(signalsTable.status, "active"),
        gte(signalsTable.entryTime, actionableSince),
        ne(signalsTable.source, "backtest")
      )
    )
    .orderBy(desc(signalsTable.tier))
    .limit(10);

  const priceCache: Record<string, number> = {};
  await Promise.all(
    [...new Set(rows.map((r) => r.symbol))].map(async (sym) => {
      const q = await fetchLastQuote(sym);
      if (q) priceCache[sym] = q.price;
    })
  );

  const result = await Promise.all(rows.map(async (s) => {
    const currentPrice = priceCache[s.symbol] ?? null;
    const progressPercent =
      currentPrice && s.entryPrice
        ? Math.min(100, Math.max(0, ((currentPrice - s.entryPrice) / (s.takeProfit - s.entryPrice)) * 100))
        : null;
    // All rows here are active + live → REAL Polygon "now" price, or an explicit
    // "unavailable" when Polygon has none (NEVER a guessed price).
    const optionSignal =
      s.optionStrike != null && s.optionExpiry
        ? await buildStandardOptionViewLive(s, currentPrice, s.takeProfit, new Date(), true, s.optionExitPrice)
        : null;
    return {
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice,
      progressPercent,
      optionSignal,
    };
  }));

  res.json(result);
});

router.post("/snapback/scan", async (req, res): Promise<void> => {
  req.log.info("Running Snapback scan");
  const scannedAt = new Date();

  const { newSignals, totalScanned } = await runScan(req.log);

  const newSignalRows = await db
    .select()
    .from(signalsTable)
    .where(and(eq(signalsTable.status, "active"), ne(signalsTable.source, "backtest")))
    .orderBy(desc(signalsTable.entryTime))
    .limit(20);

  res.json({
    scannedAt: scannedAt.toISOString(),
    newSignals,
    totalScanned,
    signals: newSignalRows.map((s) => ({
      ...s,
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      currentPrice: null,
      progressPercent: null,
    })),
  });
});

router.get("/snapback/dashboard", async (req, res): Promise<void> => {
  // Only live signals for all dashboard stats
  const allSignals = await db
    .select()
    .from(signalsTable)
    .where(ne(signalsTable.source, "backtest"))
    .orderBy(desc(signalsTable.entryTime));

  const completed = allSignals.filter((s) => s.status === "won" || s.status === "lost");
  const wins = completed.filter((s) => s.status === "won").length;
  // When live completed history is thin (<50 trades), supplement with backtest win rate
  // so the dashboard always shows a meaningful signal quality figure.
  let overallWinRate = completed.length > 0 ? (wins / completed.length) * 100 : 0;
  let totalTradesDisplay = completed.length;
  if (completed.length < 50) {
    const btCompleted = await db
      .select()
      .from(signalsTable)
      .where(
        and(
          eq(signalsTable.source, "backtest"),
          or(eq(signalsTable.status, "won"), eq(signalsTable.status, "lost")),
        ),
      );
    const btWins = btCompleted.filter((s) => s.status === "won").length;
    overallWinRate = btCompleted.length > 0 ? (btWins / btCompleted.length) * 100 : overallWinRate;
    totalTradesDisplay = btCompleted.length;
  }
  const activeSignals = allSignals.filter((s) => s.status === "active").length;
  const actionableSince = freshSignalSince();
  const hotSetups = allSignals.filter(
    (s) => s.status === "active" && s.entryTime >= actionableSince
  ).length;
  const recentActivity = allSignals.slice(0, 10);

  // Top performers: prefer live tier-3+ active signals; fall back to backtest leaders
  let topTickerSymbols = [...new Set(
    allSignals.filter((s) => s.status === "active" && s.tier >= 3).map((s) => s.symbol)
  )].slice(0, 5);

  if (topTickerSymbols.length < 3) {
    const btSignals = await db.select().from(signalsTable).where(eq(signalsTable.source, "backtest"));
    const btMap = new Map<string, { wins: number; total: number }>();
    for (const s of btSignals) {
      if (s.status !== "won" && s.status !== "lost") continue;
      if (!btMap.has(s.symbol)) btMap.set(s.symbol, { wins: 0, total: 0 });
      const entry = btMap.get(s.symbol)!;
      entry.total++;
      if (s.status === "won") entry.wins++;
    }
    const btTop = [...btMap.entries()]
      .filter(([, v]) => v.total >= 3)
      .map(([symbol, v]) => ({ symbol, wr: (v.wins / v.total) * 100 }))
      .sort((a, b) => b.wr - a.wr || 0)
      .slice(0, 5)
      .map((x) => x.symbol);
    topTickerSymbols = [...new Set([...topTickerSymbols, ...btTop])].slice(0, 5);
  }

  const topTickers = await Promise.all(topTickerSymbols.map(buildTickerStatus));

  res.json({
    overallWinRate,
    totalTrades: totalTradesDisplay,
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
      recentBreadth: 0,
      description: "Insufficient data for regime analysis",
    });
    return;
  }

  const closes = computed.map((c) => c.close);
  const current = closes[closes.length - 1];

  const bars20d = Math.min(260, closes.length);
  const sma20 = closes.slice(-bars20d).reduce((a, b) => a + b, 0) / bars20d;
  const bars50d = Math.min(500, closes.length);
  const sma50 = closes.slice(-bars50d).reduce((a, b) => a + b, 0) / bars50d;

  // ── Short-term pullback: 1-week (40-bar) high ──────────────────────────────
  // Reacts to daily moves rather than multi-month highs
  const weekBars = Math.min(40, closes.length);
  const weekHigh = Math.max(...closes.slice(-weekBars));
  const pullbackPct = ((weekHigh - current) / weekHigh) * 100;

  // Long-range for regime label only
  const allTimeHigh = Math.max(...closes);
  const longPullbackPct = ((allTimeHigh - current) / allTimeHigh) * 100;

  const currentRsi = computed[computed.length - 1].rsi;

  let regime: "extended" | "prime" | "deep" | "downtrend";
  if (longPullbackPct < 2) {
    regime = "extended";
  } else if (longPullbackPct < 8) {
    regime = "prime";
  } else if (longPullbackPct < 18) {
    regime = "deep";
  } else {
    regime = "downtrend";
  }

  // ── Watchlist breadth: distinct tickers with live scan signals last 3 days ─
  // Unique BDT data — how many of our tickers are actually setting up right now
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  const recentRows = await db
    .select({ symbol: signalsTable.symbol })
    .from(signalsTable)
    .where(
      and(
        gte(signalsTable.entryTime, threeDaysAgo),
        ne(signalsTable.source, "backtest"),
      ),
    );
  const recentBreadth = new Set(recentRows.map((r) => r.symbol)).size;
  const breadthScore = Math.min(100, recentBreadth * 14);   // 7 tickers ≈ 100

  // ── Component scores ───────────────────────────────────────────────────────
  // RSI: below 60 starts scoring; below 40 = near max
  const rsiScore  = Math.max(0, Math.min(100, (60 - currentRsi) * 3.5));
  // Pullback: 1-week high; 1%→12, 5%→60, 8%→96
  const pullScore = Math.min(100, pullbackPct * 12);
  // Weights: pullback 40%, RSI 35%, breadth 25%
  const snapbackScore = Math.round(
    Math.min(100, Math.max(0, pullScore * 0.40 + rsiScore * 0.35 + breadthScore * 0.25)),
  );

  const refIdx = Math.max(0, closes.length - 14);
  const spyChangePercent = ((current - closes[refIdx]) / closes[refIdx]) * 100;

  // ── Action description ─────────────────────────────────────────────────────
  let description: string;
  if (snapbackScore >= 80) {
    description = `Deep dip confirmed — ${recentBreadth} watchlist tickers setting up. Load full positions on confirmed signals.`;
  } else if (snapbackScore >= 60) {
    description = `Healthy pullback with ${recentBreadth} active tickers. Take all active signals at standard size.`;
  } else if (snapbackScore >= 40) {
    description = `Mixed conditions — stick to T4/T5 (Prime & Apex) setups only. Reduce position size.`;
  } else if (snapbackScore >= 20) {
    description = `Market running extended — no new positions. Let active trades run, wait for real pullback.`;
  } else {
    description = `SPY near highs with RSI ${currentRsi.toFixed(0)} — stand aside. Conditions not ready for new entries.`;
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
    recentBreadth,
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
  const config = await getFullTickerConfig(symbol);
  const candles = await fetch30mBars(symbol, 80);
  const signal = detectCurrentSignal(candles, config);

  const signalStatus = getSignalStatus(signal.isSignal, signal.isSetupWarning);

  const insight = await generateInsight(
    symbol,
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

// ─── Backtest: Interactive Simulator (no DB write) ────────────────────────────

router.post("/snapback/backtest/simulate", async (req, res): Promise<void> => {
  const body = BacktestSimulateBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const { symbol, rsiPeriod, oversoldLevel, takeProfitPct, stopLossPct, months } = body.data;
  const bigDipperLevel = body.data.bigDipperLevel ?? Math.max(10, oversoldLevel - 6);

  const to = new Date();
  const from = new Date(to.getTime() - months * 30 * 24 * 60 * 60 * 1000);
  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  const candles = await fetch30mBarsRange(symbol, fromStr, toStr);
  const config = { rsiPeriod, oversoldLevel, bigDipperLevel, takeProfitPct, stopLossPct, name: symbol };
  const signals = runBacktest(candles, config);

  const completed = signals.filter((s) => s.status !== "pending");
  const wonTrades = completed.filter((s) => s.status === "won");
  const lostTrades = completed.filter((s) => s.status === "lost");
  const winRate = completed.length > 0 ? (wonTrades.length / completed.length) * 100 : 0;
  const avgWinPct =
    wonTrades.length > 0
      ? wonTrades.reduce((sum, s) => sum + (s.pnlPercent ?? 0), 0) / wonTrades.length
      : 0;
  const avgLossPct =
    lostTrades.length > 0
      ? lostTrades.reduce((sum, s) => sum + (s.pnlPercent ?? 0), 0) / lostTrades.length
      : 0;
  const totalWinPnl = wonTrades.reduce((sum, s) => sum + (s.pnlPercent ?? 0), 0);
  const totalLossPnl = Math.abs(lostTrades.reduce((sum, s) => sum + (s.pnlPercent ?? 0), 0));
  const profitFactor =
    totalLossPnl > 0 ? totalWinPnl / totalLossPnl : totalWinPnl > 0 ? 99 : 0;

  // Max drawdown from cumulative equity curve
  let peak = 0, equity = 0, maxDrawdown = 0;
  for (const t of completed) {
    equity += t.pnlPercent ?? 0;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDrawdown) maxDrawdown = dd;
  }

  req.log.info({ symbol, trades: signals.length, winRate: winRate.toFixed(1) }, "Backtest simulate complete");

  res.json({
    symbol,
    config: { rsiPeriod, oversoldLevel, takeProfitPct, stopLossPct },
    trades: signals.map((s) => ({
      entryTime: s.entryTime.toISOString(),
      exitTime: s.exitTime?.toISOString() ?? null,
      entryPrice: s.entryPrice,
      exitPrice: s.exitPrice,
      stopLoss: s.stopLoss,
      takeProfit: s.takeProfit,
      status: s.status,
      pnlPercent: s.pnlPercent,
      rsiAtEntry: s.rsiAtEntry,
    })),
    stats: {
      winRate: parseFloat(winRate.toFixed(1)),
      totalTrades: completed.length,
      wins: wonTrades.length,
      losses: lostTrades.length,
      pending: signals.length - completed.length,
      avgWinPct: parseFloat(avgWinPct.toFixed(2)),
      avgLossPct: parseFloat(avgLossPct.toFixed(2)),
      profitFactor: parseFloat(profitFactor.toFixed(2)),
      maxDrawdownPct: parseFloat(maxDrawdown.toFixed(2)),
    },
  });
});

// ─── Backtest: Historical Seeder ──────────────────────────────────────────────

router.post("/snapback/backtest/run", async (req, res): Promise<void> => {
  const body = BacktestRunBody.safeParse(req.body ?? {});
  // Ops guard: this endpoint runs an expensive background job and (with force=true)
  // destructively deletes signal rows, so it must not be publicly callable. Require a
  // shared admin secret. Fail closed if the secret isn't configured.
  const adminSecret = process.env.BDT_ADMIN_SECRET;
  const provided = req.headers["x-bdt-admin"] as string | undefined;
  if (!adminSecret || provided !== adminSecret) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const months = body.success ? body.data.months : 6;
  const force = body.success ? body.data.force : false;

  const to = new Date();
  const from = new Date(to.getTime() - months * 30 * 24 * 60 * 60 * 1000);
  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  // Seedable = full watchlist (hardcoded + admin-added dynamic tickers) minus
  // forward-only tickers (no trustworthy history → never fabricate backtest data
  // for them, e.g. SPCX). Matches rebuild-track-record.ts.
  const fullWatchlist = await getFullWatchlist();
  const seedable = fullWatchlist.filter((s) => !NO_SEED_TICKERS.has(s));

  req.log.info({ months, force, fromStr, toStr, tickers: seedable.length }, "Starting historical backtest seed (background)");

  // Respond immediately so the request doesn't time out on production
  res.status(202).json({ status: "seeding", months, force, tickers: seedable.length });

  // Run seed in background — fire and forget
  (async () => {
    // On a full re-seed, prune orphan backtest rows for any symbol no longer eligible
    // (removed tickers, or forward-only names that must never carry backtest data). This
    // reconciles the table with the current honest book — live rows are left untouched.
    if (force) {
      // Backtest orphans: drop seeded rows for removed / forward-only symbols.
      await db
        .delete(signalsTable)
        .where(and(eq(signalsTable.source, "backtest"), notInArray(signalsTable.symbol, seedable)));
      // Live orphans: drop real-but-stale live rows for symbols no longer on the
      // watchlist at all (e.g. tickers we removed). Live history for current symbols —
      // including forward-only names like SPCX, and admin-added dynamic tickers — is kept.
      await db
        .delete(signalsTable)
        .where(and(ne(signalsTable.source, "backtest"), notInArray(signalsTable.symbol, fullWatchlist)));
    }

    // force=true: re-seed every ticker, deleting its old data right before inserting new
    //   (per-ticker delete keeps it resumable — a server restart mid-run just re-triggers
    //    and already-updated tickers are skipped on the next force=false pass)
    // force=false (default): skip tickers that already have backtest data
    //   (safe retry after any interruption — picks up exactly where it left off)

    // Build set of already-seeded symbols
    const alreadySeeded = new Set<string>();
    const existing = await db
      .selectDistinct({ symbol: signalsTable.symbol })
      .from(signalsTable)
      .where(eq(signalsTable.source, "backtest"));
    for (const row of existing) alreadySeeded.add(row.symbol);

    if (!force && alreadySeeded.size > 0) {
      req.log.info({ skipping: alreadySeeded.size }, "Backtest seed: resuming — skipping already-seeded tickers");
    }

    const summaries: Array<{
      symbol: string;
      name: string;
      trades: number;
      wins: number;
      losses: number;
      winRate: number;
      avgPnlPct: number;
    }> = [];

    // Process ONE ticker at a time to stay within Polygon rate limits.
    // Non-strict fetch: accept whatever pages are returned; require ≥500 bars
    // (~6 months) to ensure a meaningful backtest.
    const MIN_BARS = 500;

    for (const symbol of seedable) {
      // force=true: re-seed this ticker (delete old data first, per-ticker for resumability)
      // force=false: skip if already seeded
      if (!force && alreadySeeded.has(symbol)) {
        req.log.info({ symbol }, "Backtest seed: skipping (already seeded)");
        continue;
      }

      try {
        // Per-ticker delete when force=true keeps the run resumable even if server restarts mid-way
        if (force && alreadySeeded.has(symbol)) {
          await db.delete(signalsTable).where(
            and(eq(signalsTable.symbol, symbol), eq(signalsTable.source, "backtest"))
          );
        }

        const config = await getFullTickerConfig(symbol);
        const candles = await fetch30mBarsRange(symbol, fromStr, toStr);

        if (candles.length < MIN_BARS) {
          req.log.warn({ symbol, bars: candles.length }, "Backtest seed: insufficient bars, skipping");
          continue;
        }

        const signals = runBacktest(candles, config);
        const completed = signals.filter((s) => s.status !== "pending");

        // Bulk insert completed signals tagged as backtest
        for (const signal of completed) {
          await db.insert(signalsTable).values({
            id: randomUUID(),
            symbol,
            entryPrice: signal.entryPrice,
            stopLoss: signal.stopLoss,
            takeProfit: signal.takeProfit,
            entryTime: signal.entryTime,
            exitTime: signal.exitTime ?? undefined,
            exitPrice: signal.exitPrice ?? undefined,
            status: signal.status,
            pnlPercent: signal.pnlPercent ?? undefined,
            rsiAtEntry: signal.rsiAtEntry,
            tier: 1,
            tierName: "Building",
            source: "backtest",
            signalType: signal.signalType ?? undefined,
          });
        }

        const wonCount = completed.filter((s) => s.status === "won").length;
        const winRate = completed.length > 0 ? (wonCount / completed.length) * 100 : 0;
        const avgPnlPct =
          completed.length > 0
            ? completed.reduce((sum, s) => sum + (s.pnlPercent ?? 0), 0) / completed.length
            : 0;

        summaries.push({
          symbol,
          name: config.name,
          trades: completed.length,
          wins: wonCount,
          losses: completed.length - wonCount,
          winRate: parseFloat(winRate.toFixed(1)),
          avgPnlPct: parseFloat(avgPnlPct.toFixed(2)),
        });

        req.log.info({ symbol, bars: candles.length, trades: completed.length, winRate: winRate.toFixed(1) }, "Backtest seed: ticker done");
      } catch (err) {
        req.log.warn({ symbol, err }, "Backtest seed: ticker failed, continuing");
      }

      // 2-second pause between tickers to respect Polygon rate limits
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    const seededCount = summaries.reduce((sum, r) => sum + r.trades, 0);
    req.log.info({ seededCount, tickers: summaries.length }, "Historical backtest seed complete");
  })().catch((err) => {
    req.log.error({ err }, "Backtest seed background job failed");
  });
});

// ─── Live signal reconciliation ───────────────────────────────────────────────
// Replays every LIVE signal against real Polygon bars (honest stop-first) and
// repairs phantom stops — losses booked when no live price existed (the market-open
// snapshot-zero cascade). Admin-guarded like /backtest/run. Runs synchronously and
// returns the correction summary so the operator can verify the result.
router.post("/snapback/live/reconcile", async (req, res): Promise<void> => {
  const adminSecret = process.env.BDT_ADMIN_SECRET;
  const provided = req.headers["x-bdt-admin"] as string | undefined;
  if (!adminSecret || provided !== adminSecret) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  req.log.info("Live signal reconciliation requested");
  try {
    const result = await reconcileLiveSignals(req.log);
    res.json({ status: "reconciled", ...result });
  } catch (err) {
    req.log.error({ err }, "Live reconciliation failed");
    res.status(500).json({ error: "Reconciliation failed" });
  }
});

// ─── Live option re-lock ──────────────────────────────────────────────────────
// Re-pulls the REAL Polygon entry (and exit, for closed rows) for every LIVE signal
// and locks it onto the row. Use this after a publish to repair active trades whose
// option entry never locked on the production server (e.g. a transient Polygon throttle
// poisoned the in-memory cache before the null-cache fix). Paced + bounded concurrency
// to respect the Polygon rate limit. Admin-guarded like /backtest/run and /live/reconcile.
// Honest by design: a row with no real Polygon price stays 'unavailable' (null) — never a
// guess. Backtest rows are intentionally left untouched.
let relockLiveRunning = false;
router.post("/snapback/options/relock-live", async (req, res): Promise<void> => {
  const adminSecret = process.env.BDT_ADMIN_SECRET;
  const provided = req.headers["x-bdt-admin"] as string | undefined;
  if (!adminSecret || provided !== adminSecret) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  // Prevent overlapping runs from competing for the shared Polygon rate limit.
  if (relockLiveRunning) {
    res.status(409).json({ error: "A re-lock job is already running" });
    return;
  }

  // Optional: limit to active rows only (the common case — fix open trades fast).
  const activeOnly = req.query.activeOnly === "1" || req.query.activeOnly === "true";

  const rows = await db
    .select()
    .from(signalsTable)
    .where(
      activeOnly
        ? and(ne(signalsTable.source, "backtest"), eq(signalsTable.status, "active"))
        : ne(signalsTable.source, "backtest")
    );

  req.log.info({ rows: rows.length, activeOnly }, "Live option re-lock requested");
  // Respond immediately so the request never times out on production.
  res.status(202).json({ status: "relocking", rows: rows.length, activeOnly });

  relockLiveRunning = true;
  (async () => {
    let updated = 0;
    let realLocked = 0;
    let unavailable = 0;
    let exitLocked = 0;
    let skipped = 0;

    for (const s of rows) {
      try {
        const meta = await lockRealOptionMeta(s.symbol, s.entryPrice, s.entryTime, s.optionIv);
        // Skip only if we can't even determine the contract (strike/expiry). A valid
        // contract with no real price is STILL written — to mark it 'unavailable'.
        if (!meta || meta.optionStrike == null || !meta.optionExpiry) {
          skipped++;
          continue;
        }

        const isClosed = (s.status === "won" || s.status === "lost") && !!s.exitTime;
        let optionExitPrice: number | null = null;
        if (isClosed) {
          optionExitPrice = await fetchRealOptionExitPrice(meta, s.exitTime!);
          if (optionExitPrice != null) exitLocked++;
        }

        if (meta.optionDataSource === "polygon") realLocked++;
        else unavailable++;

        await db
          .update(signalsTable)
          .set({
            optionStrike: meta.optionStrike,
            optionExpiry: meta.optionExpiry,
            optionIv: meta.optionIv,
            optionEntryPrice: meta.optionEntryPrice, // real price or null — never a guess
            optionContract: meta.optionContract,
            optionDataSource: meta.optionDataSource, // 'polygon' | 'yahoo' | 'unavailable'
            optionSpreadQuality: meta.optionSpreadQuality,
            ...(isClosed ? { optionExitPrice } : {}),
          })
          .where(eq(signalsTable.id, s.id));
        updated++;
      } catch (err) {
        req.log.warn({ err, symbol: s.symbol, id: s.id }, "relock-live: row failed");
        skipped++;
      }
      // Gentle pacing between rows to stay under the Polygon rate limit on the shared key.
      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    req.log.info(
      { updated, realLocked, unavailable, exitLocked, skipped },
      "Live option re-lock complete"
    );
  })()
    .catch((err) => {
      req.log.error({ err }, "Live option re-lock background job failed");
    })
    .finally(() => {
      relockLiveRunning = false;
    });
});

// ─── Backtest: Results Summary ────────────────────────────────────────────────

router.get("/snapback/backtest/results", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(eq(signalsTable.source, "backtest"))
    .orderBy(desc(signalsTable.entryTime));

  // Group by symbol
  const bySymbol = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!bySymbol.has(row.symbol)) bySymbol.set(row.symbol, []);
    bySymbol.get(row.symbol)!.push(row);
  }

  const summaries = [];
  for (const [symbol, signals] of bySymbol) {
    const completed = signals.filter((s) => s.status === "won" || s.status === "lost");
    const wins = completed.filter((s) => s.status === "won").length;
    const winRate = completed.length > 0 ? (wins / completed.length) * 100 : 0;
    const avgPnlPct =
      completed.length > 0
        ? completed.reduce((sum, s) => sum + (s.pnlPercent ?? 0), 0) / completed.length
        : 0;
    const config = await getFullTickerConfig(symbol);
    summaries.push({
      symbol,
      name: config.name,
      trades: completed.length,
      wins,
      losses: completed.length - wins,
      winRate: parseFloat(winRate.toFixed(1)),
      avgPnlPct: parseFloat(avgPnlPct.toFixed(2)),
    });
  }

  summaries.sort((a, b) => b.winRate - a.winRate || b.trades - a.trades);
  res.json(summaries);
});

// ─── All Trade Rows (backtest + live completed) ───────────────────────────────

router.get("/snapback/backtest/trades", async (req, res): Promise<void> => {
  const symbol = typeof req.query.symbol === "string" ? req.query.symbol.toUpperCase() : null;
  const limit = Math.min(10000, parseInt(String(req.query.limit ?? "5000"), 10) || 5000);

  const conditions = [or(eq(signalsTable.status, "won"), eq(signalsTable.status, "lost"))!];
  if (symbol) conditions.push(eq(signalsTable.symbol, symbol));

  const rows = await db
    .select()
    .from(signalsTable)
    .where(and(...conditions))
    .orderBy(desc(signalsTable.entryTime))
    .limit(limit);

  res.json(rows.map((s) => ({
    ...s,
    entryTime: s.entryTime.toISOString(),
    exitTime: s.exitTime?.toISOString() ?? null,
  })));
});

// ─── Sector Overview (sector ETF heatmap data) ───────────────────────────────

const SECTOR_ETFS = [
  { symbol: "SPY", name: "S&P 500" },
  { symbol: "QQQ", name: "Nasdaq 100" },
  { symbol: "IWM", name: "Small Caps" },
  { symbol: "DIA", name: "Dow 30" },
  { symbol: "XLK", name: "Technology" },
  { symbol: "XLF", name: "Financials" },
  { symbol: "XLE", name: "Energy" },
  { symbol: "XLY", name: "Cons. Discret." },
  { symbol: "XLP", name: "Cons. Staples" },
  { symbol: "XLV", name: "Healthcare" },
  { symbol: "XLC", name: "Comm. Services" },
  { symbol: "XLI", name: "Industrials" },
  { symbol: "XLB", name: "Materials" },
  { symbol: "XLU", name: "Utilities" },
  { symbol: "XLRE", name: "Real Estate" },
  { symbol: "GLD", name: "Gold/Metals" },
  { symbol: "SLV", name: "Silver" },
  { symbol: "USO", name: "Crude Oil" },
  { symbol: "SMH", name: "Semiconductors" },
  { symbol: "KRE", name: "Regional Banks" },
  { symbol: "ARKK", name: "Innovation/ARK" },
  { symbol: "ITB", name: "Homebuilders" },
  { symbol: "JETS", name: "Airlines" },
  { symbol: "XOP", name: "Oil & Gas Explor." },
  { symbol: "IYT", name: "Transports" },
  { symbol: "TAN", name: "Solar" },
  { symbol: "NASA", name: "Space Innovators" },
  { symbol: "UFO", name: "Space (Satellites)" },
];

// ─── Performance Stats (for /stats page) ─────────────────────────────────────

router.get("/snapback/stats", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(eq(signalsTable.source, "backtest"))
    .orderBy(desc(signalsTable.entryTime));

  const completed = rows.filter((s) => s.status === "won" || s.status === "lost");
  const wonTrades  = completed.filter((s) => s.status === "won");
  const lostTrades = completed.filter((s) => s.status === "lost");

  const totalTrades = completed.length;
  const wins   = wonTrades.length;
  const losses = lostTrades.length;
  const winRate = totalTrades > 0 ? parseFloat(((wins / totalTrades) * 100).toFixed(1)) : 0;

  const avgWinPct = wonTrades.length > 0
    ? parseFloat((wonTrades.reduce((s, t) => s + (t.pnlPercent ?? 0), 0) / wonTrades.length).toFixed(2))
    : 0;
  const avgLossPct = lostTrades.length > 0
    ? parseFloat((lostTrades.reduce((s, t) => s + (t.pnlPercent ?? 0), 0) / lostTrades.length).toFixed(2))
    : 0;
  const rrRatio = avgLossPct !== 0
    ? parseFloat((Math.abs(avgWinPct) / Math.abs(avgLossPct)).toFixed(2))
    : 0;

  // Current streak — use live signals only, sorted by exitTime so today's losses show immediately
  const liveCompleted = await db
    .select()
    .from(signalsTable)
    .where(
      and(
        ne(signalsTable.source, "backtest"),
        or(eq(signalsTable.status, "won"), eq(signalsTable.status, "lost")),
      ),
    )
    .orderBy(desc(signalsTable.exitTime));

  let streakType = liveCompleted[0]?.status ?? "won";
  let streakCount = 0;
  for (const t of liveCompleted) {
    if (t.status === streakType) streakCount++;
    else break;
  }

  // Monthly breakdown
  const monthMap = new Map<string, { wins: number; total: number }>();
  for (const t of completed) {
    const d = t.entryTime;
    const key = `${d.toLocaleString("en-US", { month: "short" })} ${String(d.getFullYear()).slice(2)}`;
    if (!monthMap.has(key)) monthMap.set(key, { wins: 0, total: 0 });
    const e = monthMap.get(key)!;
    e.total++;
    if (t.status === "won") e.wins++;
  }
  // Sort months chronologically
  const monthly = [...monthMap.entries()]
    .map(([month, v]) => ({
      month,
      wins: v.wins,
      total: v.total,
      winRate: parseFloat(((v.wins / v.total) * 100).toFixed(1)),
    }))
    .reverse();

  // Per-ticker breakdown
  const tickerMap = new Map<string, { wins: number; losses: number; winPnl: number[]; lossPnl: number[] }>();
  for (const t of completed) {
    if (!tickerMap.has(t.symbol)) tickerMap.set(t.symbol, { wins: 0, losses: 0, winPnl: [], lossPnl: [] });
    const e = tickerMap.get(t.symbol)!;
    if (t.status === "won") { e.wins++; e.winPnl.push(t.pnlPercent ?? 0); }
    else { e.losses++; e.lossPnl.push(t.pnlPercent ?? 0); }
  }
  const byTicker = [...tickerMap.entries()]
    .map(([symbol, v]) => {
      const trades = v.wins + v.losses;
      const wr = parseFloat(((v.wins / trades) * 100).toFixed(1));
      const avgW = v.winPnl.length > 0 ? parseFloat((v.winPnl.reduce((a, b) => a + b, 0) / v.winPnl.length).toFixed(2)) : 0;
      const avgL = v.lossPnl.length > 0 ? parseFloat((v.lossPnl.reduce((a, b) => a + b, 0) / v.lossPnl.length).toFixed(2)) : 0;
      return { symbol, trades, wins: v.wins, losses: v.losses, winRate: wr, avgWinPct: avgW, avgLossPct: avgL };
    })
    .sort((a, b) => b.winRate - a.winRate || b.trades - a.trades);

  res.json({
    totalTrades,
    wins,
    losses,
    winRate,
    avgWinPct,
    avgLossPct,
    rrRatio,
    streak: { type: streakType === "won" ? "W" : "L", count: streakCount },
    monthly,
    byTicker,
  });
});

router.get("/snapback/sector-overview", async (req, res): Promise<void> => {
  const results = await Promise.allSettled(
    SECTOR_ETFS.map(async ({ symbol, name }) => {
      const candles = await fetch30mBars(symbol, 200);
      const config   = getTickerConfig(symbol);
      const computed = computeIndicators(candles, config);

      if (computed.length < 20) return null;

      const closes  = computed.map((c) => c.close);
      const current = closes[closes.length - 1];
      const rsi     = computed[computed.length - 1].rsi;

      // 5-day (≈40 30m bars) high → pullback
      const bars5d    = Math.min(40, closes.length);
      const high5d    = Math.max(...closes.slice(-bars5d));
      const pullbackPct = ((high5d - current) / high5d) * 100;

      // 5-day price change
      const refClose   = closes[Math.max(0, closes.length - 40)];
      const changePct  = ((current - refClose) / refClose) * 100;

      // Trend: SMA20-day vs SMA50-day (converted from 30m bars: × 13 bars/day)
      const sma20len  = Math.min(Math.floor(closes.length * 0.4), closes.length);
      const sma50len  = Math.min(Math.floor(closes.length * 0.8), closes.length);
      const sma20     = closes.slice(-sma20len).reduce((a, b) => a + b, 0) / sma20len;
      const sma50     = closes.slice(-sma50len).reduce((a, b) => a + b, 0) / sma50len;
      const inUptrend = sma20 > sma50;

      // Dip score: how "primed" is this sector for a Snapback setup?
      // High score = oversold + pulled back from recent high (the sweet spot)
      const rsiScore  = Math.max(0, Math.min(100, (65 - rsi) * 3));
      const pullScore = Math.min(100, pullbackPct * 15);
      const dipScore  = Math.round(rsiScore * 0.6 + pullScore * 0.4);

      // "Approaching" = within 8 RSI points of oversold
      const nearOversold = rsi <= config.oversoldLevel + 8;
      const inDipZone    = rsi <= config.oversoldLevel;

      return {
        symbol,
        name,
        rsi:           parseFloat(rsi.toFixed(1)),
        changePct:     parseFloat(changePct.toFixed(2)),
        pullbackPct:   parseFloat(pullbackPct.toFixed(2)),
        currentPrice:  parseFloat(current.toFixed(2)),
        inUptrend,
        dipScore,
        nearOversold,
        inDipZone,
        oversoldLevel: config.oversoldLevel,
      };
    }),
  );

  const sectors = (results as PromiseFulfilledResult<unknown>[])
    .filter((r) => r.status === "fulfilled" && r.value !== null)
    .map((r) => r.value)
    .sort((a: any, b: any) => b.dipScore - a.dipScore);

  res.json({ sectors, updatedAt: new Date().toISOString() });
});

// ── Alerts (persistent feed of big-move alerts, incl. sector ETFs) ─────────────

router.get("/snapback/alerts", async (req, res): Promise<void> => {
  const limitParam = parseInt(String(req.query["limit"] ?? "20"), 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 20;
  const offsetParam = parseInt(String(req.query["offset"] ?? "0"), 10);
  const offset = Number.isFinite(offsetParam) ? Math.max(offsetParam, 0) : 0;

  const [rows, [totalRow]] = await Promise.all([
    db
      .select()
      .from(alertsTable)
      .orderBy(desc(alertsTable.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ n: count() }).from(alertsTable),
  ]);

  res.json({ items: rows, total: Number(totalRow?.n ?? 0) });
});

// ── Telegram test ──────────────────────────────────────────────────────────────

router.post("/snapback/telegram/test", async (req, res): Promise<void> => {
  const results: Record<string, string> = {};

  try {
    await sendSignalAlert({ symbol: "AAPL", signalType: "big", tierName: "Apex" });
    results.entry = "sent";
  } catch {
    results.entry = "error";
  }

  try {
    await sendTradeCloseAlert({ symbol: "AAPL", outcome: "tp", pnlPercent: 3.21, signalType: "big", tierName: "Apex" });
    results.tp = "sent";
  } catch {
    results.tp = "error";
  }

  try {
    await sendTradeCloseAlert({ symbol: "AAPL", outcome: "sl", pnlPercent: -8.5, signalType: "little", tierName: "Snap" });
    results.sl = "sent";
  } catch {
    results.sl = "error";
  }

  res.json({ ok: true, results });
});

// ── Embed Insight (stocks + overview for the public sector-radar widget) ─────
// Cached in memory for 30 minutes — Gemini call + active signal lookup.
let _embedInsightCache: { ts: number; data: unknown } | null = null;

router.get("/snapback/embed-insight", async (req, res): Promise<void> => {
  if (_embedInsightCache && Date.now() - _embedInsightCache.ts < 30 * 60 * 1000) {
    res.json(_embedInsightCache.data);
    return;
  }

  // Pull active signals (these are the live setups = "potential stocks")
  const activeRows = await db
    .select({ symbol: signalsTable.symbol, entryTime: signalsTable.entryTime })
    .from(signalsTable)
    .where(eq(signalsTable.status, "active"))
    .orderBy(desc(signalsTable.entryTime))
    .limit(6);

  const activeSymbols = activeRows.map((r) => r.symbol);

  // If we have fewer than 3 active, pad with recently-won live signals
  let extraSymbols: string[] = [];
  if (activeSymbols.length < 3) {
    const recent = await db
      .select({ symbol: signalsTable.symbol })
      .from(signalsTable)
      .where(
        and(
          eq(signalsTable.status, "won"),
          eq(signalsTable.source, "live"),
        ),
      )
      .orderBy(desc(signalsTable.entryTime))
      .limit(6 - activeSymbols.length);
    extraSymbols = recent
      .map((r) => r.symbol)
      .filter((s) => !activeSymbols.includes(s));
  }

  const allStocks = [...activeSymbols, ...extraSymbols].slice(0, 5);

  // Compute sector overview (reuse same logic as /sector-overview, lightweight)
  const sectorResults = await Promise.allSettled(
    SECTOR_ETFS.map(async ({ symbol, name }) => {
      try {
        const candles = await fetch30mBars(symbol, 60);
        const config  = getTickerConfig(symbol);
        const computed = computeIndicators(candles, config);
        if (computed.length < 10) return null;
        const rsi = computed[computed.length - 1].rsi;
        return {
          name,
          inDipZone:   rsi <= config.oversoldLevel,
          nearOversold: rsi <= config.oversoldLevel + 8,
        };
      } catch {
        return null;
      }
    }),
  );

  const sectors = sectorResults
    .filter((r): r is PromiseFulfilledResult<{ name: string; inDipZone: boolean; nearOversold: boolean } | null> =>
      r.status === "fulfilled" && r.value !== null,
    )
    .map((r) => r.value!);

  const dipZoneNames  = sectors.filter((s) => s.inDipZone).map((s) => s.name);
  const primedNames   = sectors.filter((s) => !s.inDipZone && s.nearOversold).map((s) => s.name);

  const overview = await generateEmbedOverview(dipZoneNames, primedNames, allStocks);

  const data = {
    stocks:  allStocks,
    hasActive: activeSymbols.length > 0,
    overview,
    updatedAt: new Date().toISOString(),
  };
  _embedInsightCache = { ts: Date.now(), data };
  res.json(data);
});

export default router;
