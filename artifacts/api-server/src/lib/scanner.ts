import { eq, desc, and, isNull } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { fetch30mBars, fetchLastQuote } from "./polygon";
import { detectCurrentSignal } from "./strategy";
import { WATCHLIST, getTickerConfig, calculateTier } from "./tickers";
import { buildOptionRecommendation } from "./options";
import type { Logger } from "pino";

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
      const quote = await fetchLastQuote(signal.symbol);
      if (!quote) return;

      const { dayHigh, dayLow } = quote;
      const tpHit = dayHigh >= signal.takeProfit;
      const slHit = dayLow <= signal.stopLoss;

      if (tpHit || slHit) {
        const exitPrice = tpHit ? signal.takeProfit : signal.stopLoss;
        const pnlPercent = ((exitPrice - signal.entryPrice) / signal.entryPrice) * 100;

        await db
          .update(signalsTable)
          .set({
            status: tpHit ? "won" : "lost",
            exitPrice,
            exitTime: new Date(),
            pnlPercent,
          })
          .where(eq(signalsTable.id, signal.id));

        log.info(
          { symbol: signal.symbol, status: tpHit ? "won" : "lost", pnlPercent },
          "Signal auto-closed"
        );
      } else {
        await db
          .update(signalsTable)
          .set({ currentPrice: quote.price })
          .where(eq(signalsTable.id, signal.id));
      }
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
  log.info("Running auto-scan");
  const scannedAt = new Date();

  // Ensure every active signal has a candle snapshot (and corrected entryTime if possible)
  await backfillNullSnapshots(log);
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

      newSignals++;
      return id;
    })
  );

  await updateActiveSignals(log);

  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed > 0) log.warn({ failed }, "Some tickers failed during scan");

  log.info({ newSignals, totalScanned: WATCHLIST.length, durationMs: Date.now() - scannedAt.getTime() },
    "Auto-scan complete");

  return { newSignals, totalScanned: WATCHLIST.length };
}
