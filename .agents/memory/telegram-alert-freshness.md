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
again. The fix lives in the published app's cron scanner, so it only takes
effect in production after a re-publish.
