import { eq, desc, and, isNull, gte, ne, lte } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { fetch30mBars, fetch30mBarsRange, fetchLastQuote } from "./polygon";
import { detectCurrentSignal } from "./strategy";
import { WATCHLIST, getTickerConfig, getFullWatchlist, getFullTickerConfig, calculateTier } from "./tickers";
import { buildOptionRecommendation } from "./options";
import { sendSignalAlert, sendTradeCloseAlert } from "./telegram";
import type { Logger } from "pino";

/**
 * How recent a setup's trigger bar must be for it to still be an actionable "go".
 *
 * We alert on EVERY genuinely-new trade, including ones that were blocked on their
 * formation day (SL cooldown, or the closing bar) and only became recordable at the
 * next session — so the gate can't be "entry bar is today". Instead we allow any
 * entry within this window, which spans a long holiday weekend (Fri close → Tue open)
 * so a Friday-blocked setup still pings at the next open, while still excluding stale
 * multi-day carried-forward setups (entering at a days-old price is not a "go").
 *
 * Exported so the dashboard's hot-setups feed stays in lockstep with what we alert on.
 * Override with BDT_ALERT_MAX_AGE_HOURS (e.g. set very high to effectively never cap).
 * Suppressed-as-too-old events are logged with ageHours so ops can spot a missed catch-up
 * caused by an extended outage.
 */
const ALERT_MAX_AGE_HOURS = Number(process.env.BDT_ALERT_MAX_AGE_HOURS) || 96; // 4 days
export const ALERT_MAX_AGE_MS = ALERT_MAX_AGE_HOURS * 60 * 60 * 1000;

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
        // Defensive: skip malformed bars. Polygon can return 0-value OHLC for an
        // in-progress opening bar; a 0 low/open would falsely trip the stop.
        if (bar.low <= 0 || bar.open <= 0 || bar.high <= 0) continue;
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
        // Never make a TP/SL decision from a non-real-time quote. Before the first
        // session trade (at the open) there is no live price and the day range is
        // unset — acting on it is what produced the false open-time stop cascade.
        if (!quote.hasLiveTrade) return;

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

/**
 * Reconcile EVERY live signal (won / lost / active) against real Polygon 30m bars
 * using the honest stop-first rule, and correct any row whose stored outcome the
 * real price action does not support. This repairs "phantom stops" — losses booked
 * when no live price existed (e.g. the market-open snapshot-zero cascade) where the
 * stop was never actually touched.
 *
 * Unlike updateActiveSignals (active-only, sends close alerts), this revisits closed
 * rows too and sends NO Telegram alerts — it is a silent historical correction.
 * Fetches once per symbol (sequential, rate-limit friendly) and SKIPS any signal
 * whose bar fetch came back empty, so a transient Polygon failure can never
 * fabricate a reopen.
 */
export async function reconcileLiveSignals(log: Logger): Promise<{
  scanned: number;
  changed: number;
  toWon: number;
  toActive: number;
  toLost: number;
  skippedNoBars: number;
  details: Array<{ symbol: string; id: string; from: string; to: string; pnl: number | null }>;
}> {
  const live = await db
    .select()
    .from(signalsTable)
    .where(ne(signalsTable.source, "backtest"));

  // Fetch real bars once per symbol over the full needed range.
  const today = new Date().toISOString().slice(0, 10);
  const minEntryBySymbol = new Map<string, number>();
  for (const s of live) {
    const t = new Date(s.entryTime).getTime();
    minEntryBySymbol.set(s.symbol, Math.min(minEntryBySymbol.get(s.symbol) ?? Infinity, t));
  }
  const barsBySymbol = new Map<string, Awaited<ReturnType<typeof fetch30mBarsRange>>>();
  for (const [symbol, minEntry] of minEntryBySymbol) {
    const from = new Date(minEntry - 24 * 3600 * 1000).toISOString().slice(0, 10);
    try {
      // strict:true → throws on any pagination interruption. We must NEVER reconcile
      // from a partial history; a truncated series could falsely reopen a real loss
      // or hide a real exit. On failure we leave the symbol's bars empty → skip.
      barsBySymbol.set(symbol, await fetch30mBarsRange(symbol, from, today, { strict: true }));
    } catch (err) {
      log.warn({ symbol, err }, "Reconcile: bar fetch failed/truncated — skipping symbol");
      barsBySymbol.set(symbol, []);
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  let changed = 0, toWon = 0, toActive = 0, toLost = 0, skippedNoBars = 0;
  const details: Array<{ symbol: string; id: string; from: string; to: string; pnl: number | null }> = [];

  for (const signal of live) {
    const bars = barsBySymbol.get(signal.symbol) ?? [];
    if (bars.length === 0) { skippedNoBars++; continue; }

    const entryDate = new Date(signal.entryTime);
    let trueStatus: "won" | "lost" | "active" = "active";
    let exitTime: Date | null = null;
    // Honest stop-first walk: a bar that breaches the stop is a loss even if it also
    // tagged the target (we can't know intrabar order). Mirrors runBacktest.
    for (const bar of bars) {
      if (bar.time <= entryDate) continue;
      if (bar.low <= 0 || bar.high <= 0) continue;
      if (bar.low <= signal.stopLoss) { trueStatus = "lost"; exitTime = bar.time; break; }
      if (bar.high >= signal.takeProfit) { trueStatus = "won"; exitTime = bar.time; break; }
    }

    if (trueStatus === signal.status) continue;

    if (trueStatus === "active") {
      // Duplicate-active guard: if a scan already opened a replacement active trade
      // for this symbol (possible in the window between the false close and reconcile),
      // do NOT reopen this row — that would leave two live actives for one ticker.
      const existingActive = await db
        .select({ id: signalsTable.id })
        .from(signalsTable)
        .where(and(
          eq(signalsTable.symbol, signal.symbol),
          eq(signalsTable.status, "active"),
          ne(signalsTable.source, "backtest"),
          ne(signalsTable.id, signal.id),
        ));
      if (existingActive.length > 0) {
        log.warn({ symbol: signal.symbol, id: signal.id }, "Reconcile: skip reopen — active replacement already exists");
        continue;
      }
      await db.update(signalsTable).set({
        status: "active", exitPrice: null, exitTime: null, pnlPercent: null,
      }).where(eq(signalsTable.id, signal.id));
      toActive++;
    } else {
      const exitPrice = trueStatus === "won" ? signal.takeProfit : signal.stopLoss;
      const pnlPercent = ((exitPrice - signal.entryPrice) / signal.entryPrice) * 100;
      await db.update(signalsTable).set({
        status: trueStatus, exitPrice, exitTime: exitTime ?? new Date(), pnlPercent,
      }).where(eq(signalsTable.id, signal.id));
      if (trueStatus === "won") toWon++; else toLost++;
      details.push({ symbol: signal.symbol, id: signal.id, from: signal.status, to: trueStatus, pnl: Math.round(pnlPercent * 100) / 100 });
      changed++;
      continue;
    }
    details.push({ symbol: signal.symbol, id: signal.id, from: signal.status, to: trueStatus, pnl: null });
    changed++;
  }

  log.info({ scanned: live.length, changed, toWon, toActive, toLost, skippedNoBars }, "RECONCILE_SUMMARY live signals reconciled");
  return { scanned: live.length, changed, toWon, toActive, toLost, skippedNoBars, details };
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

      // SL cooldown: don't re-enter a ticker within 2 hours of a stop-loss close.
      // Prevents the confusing case where an SL alert fires and the dashboard
      // immediately shows a new active signal for the same ticker.
      const slCooldownMs = 2 * 60 * 60 * 1000;
      const since2h = new Date(Date.now() - slCooldownMs);
      const recentSL = await db
        .select({ id: signalsTable.id })
        .from(signalsTable)
        .where(
          and(
            eq(signalsTable.symbol, symbol),
            eq(signalsTable.status, "lost"),
            ne(signalsTable.source, "backtest"),
            gte(signalsTable.exitTime, since2h),
          )
        )
        .limit(1);

      if (recentSL.length > 0) {
        log.info({ symbol }, "New signal suppressed — ticker in SL cooldown (2h)");
        return null;
      }

      const liveQuote = await fetchLastQuote(symbol);
      if (liveQuote && liveQuote.hasLiveTrade && liveQuote.dayHigh >= signal.takeProfit) {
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

      // ── Alert gating ──────────────────────────────────────────────────────────
      //
      // We alert on EVERY genuinely-new trade — including setups that were blocked on
      // their formation day (SL cooldown, or the 3:30–4:00 PM closing bar) and only
      // became recordable at the next session. Reaching this point already means it's
      // a brand-new position: the `existing` active-row check above returns early
      // (drift-proof — keyed on status, not entryTime) if the ticker has an open trade,
      // and `sameCandle` prevents re-recording the same bar. detectCurrentSignal only
      // ever returns a CURRENTLY in-trade setup, so a closed trade can't be re-detected
      // and re-alerted. The 2h SL cooldown above is the only thing that throttles a
      // same-ticker re-entry, and that's intentional.
      //
      // The single remaining gate is actionability: we don't alert on a stale carried-
      // forward setup whose entry bar is many days old (e.g. after a multi-day outage
      // or a historical reconciliation), since entering at a days-old price isn't a
      // "go". ALERT_MAX_AGE_MS spans a long weekend so a Friday-blocked setup still
      // pings at Monday's open, and is shared with the dashboard's hot-setups feed.
      const alertAgeMs = scannedAt.getTime() - signalEntryTime.getTime();
      const isActionable = alertAgeMs >= 0 && alertAgeMs <= ALERT_MAX_AGE_MS;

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

      if (isActionable) {
        sendSignalAlert({
          symbol,
          signalType: signal.signalType,
          tierName,
        }).catch((err) => { log.error({ err, symbol }, "Telegram sendSignalAlert error"); });
      } else {
        log.info(
          { symbol, entryTime: signalEntryTime, ageHours: Math.round(alertAgeMs / 3_600_000) },
          "Inserted carried-forward signal — alert suppressed (entry bar too old to be actionable)"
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
