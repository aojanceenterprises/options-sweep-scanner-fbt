import { eq, desc, and, isNull, gte, ne, lte } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { fetch30mBars, fetch30mBarsRange, fetchLastQuote } from "./polygon";
import { detectCurrentSignal } from "./strategy";
import { WATCHLIST, getTickerConfig, getFullWatchlist, getFullTickerConfig, calculateTier } from "./tickers";
import { buildOptionRecommendation, lockRealOptionMeta, fetchRealOptionExitPrice } from "./options";
import { sendSignalAlert, sendTradeCloseAlert } from "./telegram";
import { recordEntryAlert, recordWinAlert } from "./alerts";
import type { Logger } from "pino";

/**
 * Alert freshness gate.
 *
 * A setup only alerts as "just fired" — and only shows in the dashboard hot-setups
 * feed — when its trigger bar belongs to the CURRENT US-market trading day
 * (America/New_York). A setup carried forward from a prior session is still a real
 * open position the dashboard must show, but re-announcing it at the next morning's
 * open is misleading and not actionable (the entry price is already hours/days stale).
 * This was the ORCL / ARM "why did this fire this morning?" bug — both were signaled
 * ~1:30pm the prior day and got re-blasted at the next open.
 *
 * We compare ET CALENDAR DAYS, not a rolling hour window: a yesterday-1:30pm setup is
 * only ~20h old at the next open and would slip through any sane hour cap.
 *
 * Escape hatch: set BDT_ALERT_PRIOR_DAY=1 to restore prior-day alerting via the legacy
 * rolling window (BDT_ALERT_MAX_AGE_HOURS, default 96h). Default OFF.
 */
const ALERT_PRIOR_DAY = process.env.BDT_ALERT_PRIOR_DAY === "1";
const ALERT_MAX_AGE_HOURS = Number(process.env.BDT_ALERT_MAX_AGE_HOURS) || 96; // legacy window
export const ALERT_MAX_AGE_MS = ALERT_MAX_AGE_HOURS * 60 * 60 * 1000;

/**
 * UTC instant of 00:00 America/New_York for the ET day containing `now`. Uses the
 * current ET wall-clock offset, so on the twice-yearly DST-transition Sundays it can be
 * off by 1h — harmless here: US markets are closed those days and no signal fires/alerts
 * at ET midnight.
 */
function startOfEtDay(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  let h = get("hour");
  if (h === 24) h = 0; // some ICU builds emit "24" at midnight
  const msIntoDay =
    h * 3_600_000 + get("minute") * 60_000 + get("second") * 1000 + now.getMilliseconds();
  return new Date(now.getTime() - msIntoDay);
}

/**
 * Minutes since ET midnight (wall-clock America/New_York) for `now`. Used to confine the
 * intraday exit safety net to the regular cash session.
 */
function etMinutesIntoDay(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  let h = get("hour");
  if (h === 24) h = 0;
  return h * 60 + get("minute");
}

/**
 * True only during the US regular cash session (09:30–16:00 ET). The strategy trades
 * regular-session 30-min bars, so a TP/SL decision made from a LIVE snapshot must be
 * confined to RTH. Outside it, quote.dayHigh/dayLow (and quote.price) reflect
 * pre-market / after-hours prints the strategy could never trade — booking an exit off
 * them is a phantom fill (this booked META as a TP "win" at 9:23am off a pre-market spike
 * that no 30-min bar ever touched, max regular-session high $575.81 vs a $581.97 target).
 * The completed-bar walk is unaffected — it may still close prior-session hits any time.
 */
function isRegularSessionET(now: Date = new Date()): boolean {
  const m = etMinutesIntoDay(now);
  return m >= 9 * 60 + 30 && m < 16 * 60;
}

/**
 * Lower bound for a setup to count as fresh/actionable. Single source of truth shared
 * by the Telegram alert gate and the dashboard hot-setups feed so they stay in
 * lockstep. Same-ET-day by default; legacy rolling window when BDT_ALERT_PRIOR_DAY=1.
 */
export function freshSignalSince(now: Date = new Date()): Date {
  return ALERT_PRIOR_DAY ? new Date(now.getTime() - ALERT_MAX_AGE_MS) : startOfEtDay(now);
}

// ── Alert policy ──────────────────────────────────────────────────────────────
// Per user request: only SETUP/entry alerts go to Telegram. The SL-Hit / TP-Hit
// "trade closed" pings are silenced. Trades still close internally (so the
// dashboard win rate / track record stays honest), we just don't ping the channel
// on every win or loss. Set BDT_SEND_CLOSE_ALERTS=1 to re-enable close alerts.
const SEND_TRADE_CLOSE_ALERTS = process.env.BDT_SEND_CLOSE_ALERTS === "1";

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
      // ── 0. Best-effort retry: lock a still-missing REAL option entry price ──
      // The entry-anchored option bar (the 30m bar STARTING at entryTime) often
      // doesn't exist yet at fire time — it hasn't closed, and Polygon's feed is
      // itself ~15min delayed on top of that — so the fire-time lock can come back
      // "unavailable" even though a real price will exist minutes later. Previously
      // the only way to pick that up was someone happening to open the ticker page
      // (lazy lock in the route). Piggybacking on this existing 30-min scan cadence
      // means every active signal missing a real price gets retried automatically,
      // with zero extra scheduling. Never touches TP/SL logic below; failures here
      // are swallowed so a Polygon hiccup can't affect signal close detection.
      // Bounded to signals that entered in the last 4h: a real "just hasn't printed
      // yet" gap resolves quickly, but some contracts (e.g. non-standard/unlisted
      // strikes) will 404 forever — without this cap we'd re-hit Polygon for that
      // dead contract every 30 min for the entire life of the trade, for nothing.
      const OPTION_RETRY_WINDOW_MS = 4 * 60 * 60 * 1000;
      if (
        signal.optionStrike != null &&
        signal.optionExpiry &&
        (signal.optionEntryPrice == null || signal.optionDataSource === "unavailable") &&
        Date.now() - new Date(signal.entryTime).getTime() <= OPTION_RETRY_WINDOW_MS
      ) {
        try {
          const retried = await lockRealOptionMeta(
            signal.symbol,
            signal.entryPrice,
            new Date(signal.entryTime),
            signal.optionIv
          );
          if (retried?.optionEntryPrice != null) {
            await db
              .update(signalsTable)
              .set({
                optionEntryPrice: retried.optionEntryPrice,
                optionStrike: retried.optionStrike,
                optionExpiry: retried.optionExpiry,
                optionContract: retried.optionContract,
                optionDataSource: retried.optionDataSource,
              })
              .where(eq(signalsTable.id, signal.id));
            log.info({ symbol: signal.symbol, price: retried.optionEntryPrice }, "Option entry price retry-locked");
          }
        } catch (err) {
          log.warn({ err, symbol: signal.symbol }, "Option entry retry-lock failed (non-fatal)");
        }
      }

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
      // The price the exit actually fills at. On a GAP (bar opens past the level)
      // this is the bar's OPEN — the real achievable fill — not the level itself.
      let exitFillRef: number | null = null;

      for (const bar of postEntryBars) {
        // Defensive: skip malformed bars. Polygon can return 0-value OHLC for an
        // in-progress opening bar; a 0 low/open would falsely trip the stop.
        if (bar.low <= 0 || bar.open <= 0 || bar.high <= 0) continue;
        // Gap-down open below SL → stop hit before any recovery
        if (bar.open <= signal.stopLoss) {
          hitSL    = true;
          exitTime = bar.time;
          exitFillRef = bar.open;
          break;
        }
        if (bar.high >= signal.takeProfit) {
          hitTP    = true;
          exitTime = bar.time;
          exitFillRef = bar.open;
          break;
        }
        if (bar.low <= signal.stopLoss) {
          hitSL    = true;
          exitTime = bar.time;
          exitFillRef = bar.open;
          break;
        }
      }

      // ── 2. Intraday safety net: catch a hit in the currently-forming bar ────
      // Completed bars after entry are handled above; this only fills the gap for
      // the in-progress 30m bar that hasn't finalized yet.
      if (!hitTP && !hitSL) {
        const quote = await fetchLastQuote(signal.symbol);
        if (!quote) return;
        // Never make a TP/SL decision from a non-real-time quote. Before the first
        // session trade (at the open) there is no live price and the day range is
        // unset — acting on it is what produced the false open-time stop cascade.
        if (!quote.hasLiveTrade) return;
        // PRE-MARKET / AFTER-HOURS GUARD: only the regular cash session (09:30–16:00 ET)
        // may book a TP/SL from a live snapshot. Outside it, quote.dayHigh/dayLow carry
        // extended-hours spikes the strategy could never trade — booking off them is a
        // phantom fill (booked META as a TP "win" at 9:23am pre-market off a spike no
        // 30-min bar touched). Completed-bar hits (above) still close prior sessions.
        if (!isRegularSessionET()) return;

        // PHANTOM-STOP FIX: quote.dayHigh / dayLow span the WHOLE session, including
        // price action from BEFORE this trade was entered. For a trade entered earlier
        // *today* (e.g. a mid-day entry well above the morning's low), that pre-entry
        // low would falsely trip the stop the instant the position opens — this is what
        // stopped out SPCX at -8% when price never actually touched the stop after entry.
        // So for a SAME-DAY entry we can only trust the CURRENT live price; the full-day
        // range is only safe when the entry was on a prior day (the whole session is
        // then genuinely post-entry).
        const enteredToday =
          entryDate.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
        const checkHigh = enteredToday ? quote.price : quote.dayHigh;
        const checkLow  = enteredToday ? quote.price : quote.dayLow;

        if (checkHigh >= signal.takeProfit) {
          hitTP    = true;
          exitTime = new Date();
          exitFillRef = quote.price;
        } else if (checkLow <= signal.stopLoss) {
          hitSL    = true;
          exitTime = new Date();
          exitFillRef = quote.price;
        } else {
          await db
            .update(signalsTable)
            .set({ currentPrice: quote.price })
            .where(eq(signalsTable.id, signal.id));
          return;
        }
      }

      const exitPrice  = gapAwareExitPrice(hitTP ? "won" : "lost", signal.takeProfit, signal.stopLoss, exitFillRef);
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

      // Lock the REAL option price at the exit moment so the closed signal shows the
      // same option gain forever without a per-row Polygon fetch (mirrors the locked
      // entry). Non-fatal — falls back to live/BS rendering if Polygon has no trade.
      try {
        if (signal.optionStrike != null && signal.optionExpiry) {
          const realExit = await fetchRealOptionExitPrice(
            {
              symbol: signal.symbol,
              optionStrike: signal.optionStrike,
              optionExpiry: signal.optionExpiry,
              optionIv: signal.optionIv,
              optionEntryPrice: signal.optionEntryPrice,
            },
            exitTime ?? new Date()
          );
          if (realExit != null && realExit > 0) {
            await db
              .update(signalsTable)
              .set({ optionExitPrice: realExit })
              .where(eq(signalsTable.id, signal.id));
          }
        }
      } catch {
        // Non-fatal — option exit price is optional
      }

      log.info(
        { symbol: signal.symbol, status: hitTP ? "won" : "lost", pnlPercent, exitTime },
        "Signal auto-closed"
      );

      // Persist TP wins to the Alerts feed (the durable version of the ephemeral
      // "✅ hit target" toast) — losses are intentionally NOT recorded here. This is
      // independent of SEND_TRADE_CLOSE_ALERTS below, which only gates Telegram pings.
      if (hitTP) {
        recordWinAlert(log, {
          symbol: signal.symbol,
          price: exitPrice,
          pnlPercent,
          tierName: signal.tierName,
        }).catch(() => {});
      }

      // SL/TP "trade closed" alerts are silenced by default (see SEND_TRADE_CLOSE_ALERTS).
      // The trade is already closed above so the dashboard track record stays honest —
      // we just don't ping the channel on every win/loss. Only setup alerts go out.
      if (SEND_TRADE_CLOSE_ALERTS) {
        sendTradeCloseAlert({
          symbol:     signal.symbol,
          outcome:    hitTP ? "tp" : "sl",
          pnlPercent,
          signalType: signal.signalType as "big" | "little" | null,
          tierName:   signal.tierName,
        }).catch(() => {});
      }
    })
  );
}

/**
 * Real fill price on exit. When the triggering bar GAPPED past the level — opened
 * ABOVE the take-profit on a gap-up, or BELOW the stop-loss on a gap-down — the
 * achievable fill is that open, not the level: a gap-up win pays MORE than target,
 * a gap-down loss books WORSE than stop. Both directions are the honest real fill.
 * When the level was merely crossed intrabar (no gap), the fill is the level itself.
 * `fillRef` is the bar open (completed-bar path) or the live price (intraday net).
 */
function gapAwareExitPrice(
  status: "won" | "lost",
  takeProfit: number,
  stopLoss: number,
  fillRef: number | null,
): number {
  if (status === "won") {
    return fillRef != null && fillRef > takeProfit ? fillRef : takeProfit;
  }
  return fillRef != null && fillRef > 0 && fillRef < stopLoss ? fillRef : stopLoss;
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
    let exitBar: (typeof bars)[number] | null = null;
    // Honest stop-first walk: a bar that breaches the stop is a loss even if it also
    // tagged the target (we can't know intrabar order). Mirrors runBacktest.
    for (const bar of bars) {
      if (bar.time <= entryDate) continue;
      if (bar.low <= 0 || bar.high <= 0) continue;
      if (bar.low <= signal.stopLoss) { trueStatus = "lost"; exitTime = bar.time; exitBar = bar; break; }
      if (bar.high >= signal.takeProfit) { trueStatus = "won"; exitTime = bar.time; exitBar = bar; break; }
    }

    if (trueStatus === signal.status) {
      // Same OUTCOME, but the stored exit PRICE can still be wrong: a gap-up must
      // fill at the bar OPEN (above target), a gap-down at the open (below stop) —
      // not the capped TP/SL level. Re-price closed rows when the honest fill drifts
      // (this is what corrected META's win from the capped +3.2% to its real gap %).
      if ((trueStatus === "won" || trueStatus === "lost") && exitBar) {
        const realExit = gapAwareExitPrice(trueStatus, signal.takeProfit, signal.stopLoss, exitBar.open);
        if (signal.exitPrice == null || Math.abs(realExit - signal.exitPrice) > 0.005) {
          const pnlPercent = ((realExit - signal.entryPrice) / signal.entryPrice) * 100;
          await db.update(signalsTable).set({
            exitPrice: realExit, exitTime: exitBar.time, pnlPercent,
          }).where(eq(signalsTable.id, signal.id));
          details.push({
            symbol: signal.symbol, id: signal.id,
            from: `${signal.status}@${signal.exitPrice ?? "?"}`,
            to: `${trueStatus}@${realExit.toFixed(2)}`,
            pnl: Math.round(pnlPercent * 100) / 100,
          });
          changed++;
        }
      }
      continue;
    }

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
      const exitPrice = gapAwareExitPrice(trueStatus, signal.takeProfit, signal.stopLoss, exitBar?.open ?? null);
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

      // Stale-signal guard: skip a setup whose TP has ALREADY been reached, so we
      // don't enter chasing a move that's over. Same phantom-stop caveat applies —
      // quote.dayHigh is the whole-session high, which for a setup that just fired
      // today includes pre-entry action. Comparing that to TP could wrongly suppress
      // a brand-new same-day setup (and its entry alert). So for a same-day entry we
      // judge "already hit" by the CURRENT price; dayHigh is only trusted when the
      // entry bar is from a prior day (the whole session is then post-entry).
      const liveQuote = await fetchLastQuote(symbol);
      if (liveQuote && liveQuote.hasLiveTrade) {
        const enteredToday =
          signalEntryTime.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10);
        const refHigh = enteredToday ? liveQuote.price : liveQuote.dayHigh;
        if (refHigh >= signal.takeProfit) {
          log.info({ symbol, refHigh, takeProfit: signal.takeProfit, enteredToday },
            "Skipping stale signal — TP already hit");
          return null;
        }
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
      // The row is always inserted (it's a real open position the dashboard must show),
      // but we only Telegram-alert when the setup is FRESH — its trigger bar belongs to
      // the current ET trading day. A setup carried forward from a prior session (e.g.
      // ORCL/ARM signaled ~1:30pm yesterday) must NOT be re-announced as "just fired" at
      // the next morning's open; the entry is stale and not actionable. detectCurrentSignal
      // only returns a CURRENTLY in-trade setup, the `existing` active-row check is
      // drift-proof (keyed on status), and `sameCandle` blocks re-recording the same bar —
      // so reaching here is a brand-new position; freshness is the only remaining gate.
      // (Override with BDT_ALERT_PRIOR_DAY=1 to restore prior-day alerting.)
      const alertAgeMs = scannedAt.getTime() - signalEntryTime.getTime();
      const isActionable =
        alertAgeMs >= 0 && signalEntryTime.getTime() >= freshSignalSince(scannedAt).getTime();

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
        // Lock the standard option contract at fire time using the REAL Polygon
        // price of the exact contract at the entry moment (entry-anchored strike +
        // expiry, real 30-min bar price). We persist the FULL contract so every view
        // renders the same locked call forever — no recompute, no drift, no
        // Black-Scholes guess for the entry cost basis (BS only if Polygon has no
        // trade for the contract that day). For IV/liquidity context we still pull a
        // snapshot, but the entry PRICE is real.
        // Fire time: now ≈ entry, so Yahoo may stand in for the entry price if Polygon
        // has no trade yet (opt in with allowYahooEntry=true). Lazy locks elsewhere do not.
        const meta = await lockRealOptionMeta(symbol, signal.entryPrice, signalEntryTime, undefined, true);
        // Persist the contract even when Polygon had no real entry price: the
        // strike/expiry are deterministic (real), only the price is unavailable.
        // We store optionEntryPrice as null in that case — never a guessed value.
        if (meta?.optionStrike && meta.optionExpiry) {
          // Best-effort IV + liquidity enrichment from a live snapshot (non-fatal).
          const snapRec = await buildOptionRecommendation(symbol, signal.entryPrice, signal.takeProfit).catch(() => null);
          await db
            .update(signalsTable)
            .set({
              optionEntryPrice: meta.optionEntryPrice,
              optionStrike: meta.optionStrike,
              optionExpiry: meta.optionExpiry,
              optionIv: snapRec?.iv ?? meta.optionIv,
              optionContract: meta.optionContract,
              optionDataSource: meta.optionDataSource,
              optionOpenInterest: snapRec?.openInterest ?? null,
              optionDayVolume: snapRec?.dayVolume ?? null,
              optionSpreadQuality: snapRec?.spreadQuality ?? "unavailable",
            })
            .where(eq(signalsTable.id, id));
        }
      } catch {
        // Non-fatal — option metadata is optional
      }

      if (isActionable) {
        sendSignalAlert({
          symbol,
          signalType: signal.signalType,
          tierName,
        }).catch((err) => { log.error({ err, symbol }, "Telegram sendSignalAlert error"); });
        recordEntryAlert(log, {
          symbol,
          price: signal.entryPrice,
          signalType: signal.signalType ?? null,
          tierName,
        }).catch(() => {});
      } else {
        log.info(
          { symbol, entryTime: signalEntryTime, ageHours: Math.round(alertAgeMs / 3_600_000) },
          "Inserted carried-forward signal — alert suppressed (entry bar is from a prior trading day, not actionable today)"
        );
      }

      newSignals++;
      return id;
    })
  );

  await updateActiveSignals(log);

  // Self-healing pass: retry option exit prices for recently closed trades that
  // missed at close time (e.g. closed at 9:30 AM before Polygon had intraday data).
  // Limit to trades closed within the last 24h so this stays cheap every tick.
  try {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const missingExits = await db
      .select()
      .from(signalsTable)
      .where(
        and(
          eq(signalsTable.status, "won"),
          ne(signalsTable.source, "backtest"),
          isNull(signalsTable.optionExitPrice),
          gte(signalsTable.exitTime, oneDayAgo)
        )
      );

    for (const row of missingExits) {
      if (row.optionStrike == null || !row.optionExpiry) continue;
      try {
        const realExit = await fetchRealOptionExitPrice(
          {
            symbol: row.symbol,
            optionStrike: row.optionStrike,
            optionExpiry: row.optionExpiry,
            optionIv: row.optionIv,
            optionEntryPrice: row.optionEntryPrice,
          },
          row.exitTime ?? new Date()
        );
        if (realExit != null && realExit > 0) {
          await db
            .update(signalsTable)
            .set({ optionExitPrice: realExit })
            .where(eq(signalsTable.id, row.id));
          log.info({ symbol: row.symbol, realExit }, "Self-healed missing option exit price");
        }
      } catch {
        // Non-fatal
      }
    }
  } catch {
    // Non-fatal — never block the scan
  }

  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed > 0) log.warn({ failed }, "Some tickers failed during scan");

  log.info({ newSignals, totalScanned: watchlist.length, durationMs: Date.now() - scannedAt.getTime() },
    "Auto-scan complete");

  return { newSignals, totalScanned: watchlist.length };
}
