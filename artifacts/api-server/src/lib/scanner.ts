import { eq, desc, and, isNull, gte, ne, lte } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { fetch30mBars, fetch30mBarsRange, fetchLastQuote } from "./polygon";
import { detectCurrentSignal } from "./strategy";
import { WATCHLIST, getTickerConfig, getFullWatchlist, getFullTickerConfig, calculateTier } from "./tickers";
import { buildOptionRecommendation } from "./options";
import { sendSignalAlert, sendTradeCloseAlert } from "./telegram";
import type { Logger } from "pino";

// A signal is only "fresh" enough to alert on if its trigger bar fired within
// this window — kept in lockstep with the dashboard's "Today's Signals" 24h
// filter so every Telegram alert maps to a signal the user actually sees.
const ALERT_FRESHNESS_MS = 24 * 60 * 60 * 1000;

// ── Concurrency guard ─────────────────────────────────────────────────────────
// Prevents duplicate alerts when the cron auto-scan and the Force Scan button
// fire at the same time. Both calls share this process-level flag; the second
// caller bails out immediately rather than running a parallel scan that races
// the DB check-then-insert and produces duplicate inserts + duplicate Telegrams.
let _scanActive = false;

export async function updateActiveSignals(log: Logger, filterSymbol?: string) {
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
      // ── 1. Walk every 30m bar from entry date → today ───────────────────────
      // The old approach (dayHigh/dayLow from fetchLastQuote) only covered the
      // CURRENT trading day. Any TP/SL hit on a prior day since entry was silently
      // missed, leaving winning trades stuck as "active" and understating win rate.
      const entryDate = new Date(signal.entryTime);
      const fromDate  = entryDate.toISOString().slice(0, 10);
      const toDate    = new Date().toISOString().slice(0, 10);
      const bars      = await fetch30mBarsRange(signal.symbol, fromDate, toDate);

      // Only check bars that opened AFTER the signal bar closed.
      const postEntryBars = bars.filter((b) => b.time > entryDate);

      let hitTP    = false;
      let hitSL    = false;
      let exitTime: Date | null = null;

      for (const bar of postEntryBars) {
        // Gap-down open below SL → stop hit before any recovery
        if (bar.open <= signal.stopLoss) {
          hitSL    = true;
          exitTime = bar.time;
          break;
        }
        if (bar.high >= signal.takeProfit) {
          hitTP    = true;
          exitTime = bar.time;
          break;
        }
        if (bar.low <= signal.stopLoss) {
          hitSL    = true;
          exitTime = bar.time;
          break;
        }
      }

      // ── 2. Intraday safety net: today's real-time high/low ──────────────────
      // Catches a hit in a currently-open 30m bar that hasn't been finalized yet.
      if (!hitTP && !hitSL) {
        const quote = await fetchLastQuote(signal.symbol);
        if (!quote) return;

        if (quote.dayHigh >= signal.takeProfit) {
          hitTP    = true;
          exitTime = new Date();
        } else if (quote.dayLow <= signal.stopLoss) {
          hitSL    = true;
          exitTime = new Date();
        } else {
          await db
            .update(signalsTable)
            .set({ currentPrice: quote.price })
            .where(eq(signalsTable.id, signal.id));
          return;
        }
      }

      const exitPrice  = hitTP ? signal.takeProfit : signal.stopLoss;
      const pnlPercent = ((exitPrice - signal.entryPrice) / signal.entryPrice) * 100;

      // Atomic close: the WHERE includes status='active' so a concurrent call
      // (e.g. cron scan + ticker page view both running at the same time) that
      // already closed this signal will get 0 rows back and skip the alert.
      const closed = await db
        .update(signalsTable)
        .set({
          status:    hitTP ? "won" : "lost",
          exitPrice,
          exitTime:  exitTime ?? new Date(),
          pnlPercent,
        })
        .where(and(eq(signalsTable.id, signal.id), eq(signalsTable.status, "active")))
        .returning({ id: signalsTable.id });

      if (closed.length === 0) {
        log.info({ symbol: signal.symbol }, "Close skipped — signal already closed by concurrent call");
        return;
      }

      log.info(
        { symbol: signal.symbol, status: hitTP ? "won" : "lost", pnlPercent, exitTime },
        "Signal auto-closed"
      );

      sendTradeCloseAlert({
        symbol:     signal.symbol,
        outcome:    hitTP ? "tp" : "sl",
        pnlPercent,
        signalType: signal.signalType as "big" | "little" | null,
        tierName:   signal.tierName,
      }).catch(() => {});
    })
  );
}

async function backfillNullSnapshots(log: Logger) {
  const nullSnapshotSignals = await db
    .select()
    .from(signalsTable)
    .where(and(eq(signalsTable.status, "active"), isNull(signalsTable.candleSnapshot)));

  if (nullSnapshotSignals.length === 0) return;

  log.info({ count: nullSnapshotSignals.length }, "Backfilling candle snapshots for active signals");

  await Promise.allSettled(
    nullSnapshotSignals.map(async (sig) => {
      const config = getTickerConfig(sig.symbol);
      const candles = await fetch30mBars(sig.symbol, 150);
      if (!candles.length) return;

      const detected = detectCurrentSignal(candles, config);
      const snapshotPayload = candles.map((c) => ({
        t: c.time.toISOString(), o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume,
      }));

      // Also fix entryTime if the re-detected entry price matches the stored one (same signal bar)
      const entryPriceMatch = detected.isSignal && Math.abs(detected.entryPrice - sig.entryPrice) < 0.01;

      await db.update(signalsTable).set({
        candleSnapshot: JSON.stringify(snapshotPayload),
        ...(entryPriceMatch ? { entryTime: detected.entryTime } : {}),
      }).where(eq(signalsTable.id, sig.id));

      log.info({ symbol: sig.symbol, entryTimeFixed: entryPriceMatch }, "Backfilled snapshot for active signal");
    })
  );
}

export async function runScan(log: Logger): Promise<{ newSignals: number; totalScanned: number }> {
  if (_scanActive) {
    log.info("runScan already in progress — skipping concurrent trigger");
    return { newSignals: 0, totalScanned: 0 };
  }
  _scanActive = true;
  try {
    return await _runScanImpl(log);
  } finally {
    _scanActive = false;
  }
}

async function _runScanImpl(log: Logger): Promise<{ newSignals: number; totalScanned: number }> {
  log.info("Running auto-scan");
  const scannedAt = new Date();

  // Ensure every active signal has a candle snapshot (and corrected entryTime if possible)
  await backfillNullSnapshots(log);
  let newSignals = 0;

  const watchlist = await getFullWatchlist();

  const results = await Promise.allSettled(
    watchlist.map(async (symbol) => {
      const config = await getFullTickerConfig(symbol);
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

      // Use the actual signal bar time (when the trigger candle fired) for dedup + storage.
      // Previously used lastCandle.time which caused entryTime/entryPrice mismatches when
      // the signal bar was several sessions in the past (e.g. AMZN Jun 1 bar detected on Jun 3 scan).
      const signalEntryTime = signal.entryTime;

      const sameCandle = await db
        .select()
        .from(signalsTable)
        .where(and(eq(signalsTable.symbol, symbol), eq(signalsTable.entryTime, signalEntryTime)))
        .limit(1);

      if (sameCandle.length > 0) return null;

      // SL cooldown: don't re-enter a ticker within 6 hours of a stop-loss close.
      // Prevents the confusing case where an SL alert fires and the dashboard
      // immediately shows a new active signal for the same ticker.
      const slCooldownMs = 6 * 60 * 60 * 1000;
      const since6h = new Date(Date.now() - slCooldownMs);
      const recentSL = await db
        .select({ id: signalsTable.id })
        .from(signalsTable)
        .where(
          and(
            eq(signalsTable.symbol, symbol),
            eq(signalsTable.status, "lost"),
            ne(signalsTable.source, "backtest"),
            gte(signalsTable.exitTime, since6h),
          )
        )
        .limit(1);

      if (recentSL.length > 0) {
        log.info({ symbol }, "New signal suppressed — ticker in SL cooldown (6h)");
        return null;
      }

      const liveQuote = await fetchLastQuote(symbol);
      if (liveQuote && liveQuote.dayHigh >= signal.takeProfit) {
        log.info({ symbol, dayHigh: liveQuote.dayHigh, takeProfit: signal.takeProfit },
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

      const snapshotPayload = candles.map((c) => ({
        t: c.time.toISOString(), o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume,
      }));

      await db.insert(signalsTable).values({
        id,
        symbol,
        entryPrice: signal.entryPrice,
        stopLoss: signal.stopLoss,
        takeProfit: signal.takeProfit,
        entryTime: signalEntryTime,
        status: "active",
        rsiAtEntry: signal.rsiAtEntry,
        tier,
        tierName,
        signalType: signal.signalType ?? undefined,
        candleSnapshot: JSON.stringify(snapshotPayload),
      });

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

      // Only alert for signals whose trigger bar is genuinely fresh — matching
      // the dashboard's "Today's Signals" 24h window. detectCurrentSignal carries
      // an in-trade setup forward, so a signal that fired days ago still reports
      // isSignal=true with its ORIGINAL (old) entryTime. Inserting it keeps the
      // track record honest, but firing a "just fired" alert on it is misleading
      // spam (and never matches what the user sees on the dashboard).
      const ageMs = Date.now() - signalEntryTime.getTime();
      const isFreshSignal = ageMs <= ALERT_FRESHNESS_MS;

      // Per-ticker 24h dedup: suppress the alert if ANY live signal for this ticker
      // was already inserted today (within ALERT_FRESHNESS_MS). The sameCandle check
      // above covers exact-bar duplicates; this covers two extra cases:
      //   1. Concurrent scans (auto-scan cron + Force Scan button) that both pass the
      //      non-atomic DB check and race to insert — the second insert's entryTime
      //      could match or differ, so we gate the ALERT separately from the record.
      //   2. Fresh Polygon bars shifting the detected entryTime slightly: a signal
      //      alerted this morning at bar T1 gets re-detected at bar T2 (same trade,
      //      different bar reference) after a server restart with updated data.
      let suppressAlert = false;
      if (isFreshSignal) {
        const since24h = new Date(Date.now() - ALERT_FRESHNESS_MS);
        const recentForTicker = await db
          .select({ id: signalsTable.id })
          .from(signalsTable)
          .where(
            and(
              eq(signalsTable.symbol, symbol),
              gte(signalsTable.entryTime, since24h),
              ne(signalsTable.source, "backtest"),
            )
          )
          .limit(1);
        suppressAlert = recentForTicker.length > 0;
      }

      if (isFreshSignal && !suppressAlert) {
        sendSignalAlert({
          symbol,
          signalType: signal.signalType,
          tierName,
        }).catch(() => {});
      } else if (isFreshSignal) {
        log.info(
          { symbol, entryTime: signalEntryTime },
          "Alert suppressed — ticker already alerted within 24h"
        );
      } else {
        log.info(
          { symbol, entryTime: signalEntryTime, ageHours: (ageMs / 3_600_000).toFixed(1) },
          "Inserted stale carried-forward signal — alert suppressed (entry bar older than 24h)"
        );
      }

      newSignals++;
      return id;
    })
  );

  await updateActiveSignals(log);

  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed > 0) log.warn({ failed }, "Some tickers failed during scan");

  log.info({ newSignals, totalScanned: watchlist.length, durationMs: Date.now() - scannedAt.getTime() },
    "Auto-scan complete");

  return { newSignals, totalScanned: watchlist.length };
}
