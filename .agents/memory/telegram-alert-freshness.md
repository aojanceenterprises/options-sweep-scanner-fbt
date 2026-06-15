---
name: Telegram alert freshness
description: Why Telegram signal alerts must be gated on a freshness window that stays in lockstep with the dashboard's "Today's Signals" filter.
---

# Telegram alert freshness gate

Telegram "just fired" alerts are sent from `runScan` (scanner.ts) on every newly
inserted live signal row. They MUST be gated so an alert only fires when the
signal's trigger bar is within the same 24h window the dashboard uses for
"Today's Signals" (`/snapback/signals/hot`: status=active, source≠backtest,
entryTime ≥ now−24h).

**Why:** `detectCurrentSignal` carries an in-trade setup forward — a signal that
triggered days ago still returns `isSignal=true` with its ORIGINAL (old)
`entryTime` until it hits TP/SL. If alerts fire on every insert, a stale
carried-forward signal (entry bar 3–10 days old) blasts a misleading "just
fired" notice that never appears on the dashboard. Real incident: after a prod
data reconciliation, the next scan inserted a batch of currently-in-trade
signals with old entry times and spammed the channel; only the genuinely-fresh
few (entry that day) showed under "Today's Signals".

**How to apply:** Still INSERT the row (track-record honesty), but only call
`sendSignalAlert` when `Date.now() - signalEntryTime <= ALERT_FRESHNESS_MS`
(24h). Keep `ALERT_FRESHNESS_MS` in lockstep with the `/signals/hot` 24h filter —
if one window changes, change both or alerts and the dashboard will disagree
again.

## Two additional dedup layers added after duplicate-alert incidents

### 1. Concurrency guard (`_scanActive` flag in scanner.ts)
The cron auto-scan (`:00` and `:30` of every market hour) and the Force Scan
button both call `runScan`. If they fire at the same time, both pass the
non-atomic `existing`/`sameCandle` DB checks before either inserts → both
insert + alert for the same ticker. Fix: `runScan` is now a thin wrapper that
checks/sets `_scanActive`; the second caller returns `{newSignals:0}` immediately.
The real work lives in `_runScanImpl`.

### 2. Per-ticker 24h alert dedup (DB query before `sendSignalAlert`)
Before alerting, scanner checks if ANY live (`source ≠ 'backtest'`) signal for
the same ticker already exists with `entryTime >= now−24h`. If yes → suppress
alert (but still INSERT the record). This catches:
- Residual race slipping past the concurrency guard (entryTimes differ)
- Server restart with fresh Polygon bars shifting detected entryTime (same trade,
  different bar reference) — the `sameCandle` exact-match check would miss this

**Rule:** a ticker can only send ONE Telegram alert per 24-hour window, regardless
of how many concurrent scans run or how many times its signal is re-detected.
