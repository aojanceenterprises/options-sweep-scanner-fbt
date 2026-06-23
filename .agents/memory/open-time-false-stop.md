---
name: Open-time false stop cascade
description: Why active signals get falsely stopped at the 9:30 ET open and how the exit scanner must guard against non-real-time Polygon snapshots.
---

# Open-time false-stop cascade

## Symptom
A burst of "SL Hit" Telegram alerts fires for many unrelated tickers at ~9:30–9:31 ET
(market open), each booked at exactly `-stopLossPct` even when the chart shows price
never approached the stop (e.g. price rose after entry). Only SL fires, never TP.

## Root cause
The exit scanner's intraday safety net (`updateActiveSignals`) decides TP/SL from
`fetchLastQuote`. Polygon's snapshot `day` object reports **0** for o/h/l/c until the
first consolidated trade of the regular session. At the open the first auto-scan runs
(cron's first daily tick is 9:30 ET) and:
- `dayLow = t.day?.l ?? price` — `??` does NOT catch `0`, so `dayLow` became `0`.
- `quote.dayLow <= signal.stopLoss` → `0 <= stopLoss` → true for **every** active signal.
- Each is booked lost at `exitPrice = signal.stopLoss`, so pnl = exactly `-stopLossPct`
  (that's why the alert % equals the ticker's configured stop, not real price action).
- TP never false-fires because `dayHigh = 0` never exceeds `takeProfit`.

## Rule
**Never make a TP/SL exit decision from a non-real-time price.**
- Guard day high/low with `> 0` and fall back to the live last-trade price, never `0`.
- `fetchLastQuote` exposes `hasLiveTrade` (true only when `lastTrade.p > 0` OR `day.c > 0`);
  the snapshot `price` can silently fall back to the **stale** prevDay close before the
  open, so quote-based exit/stale-skip logic must gate on `hasLiveTrade`.
- Defensively skip malformed (`<= 0`) OHLC bars in the bar-walk too.

**Why:** `??` only guards null/undefined; a real `0` from an unpopulated snapshot is the
trap. This is a latent bug that re-triggers any morning Polygon's day range isn't ready
when the 9:30 scan runs.

## Data aftermath
The bug already CLOSES real active trades as `lost` in whatever environment ran the scan
(production). Code fix prevents recurrence but does NOT un-corrupt rows — a separate
prod reconciliation is needed to reopen the falsely-closed signals (status back to
`active`, clear exitPrice/exitTime/pnlPercent) for the affected open-time batch. See
`prod-data-reconciliation.md`.
