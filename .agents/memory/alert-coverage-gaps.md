---
name: Silent alert coverage gaps
description: Two ways a real same-day buy setup can be detected/stored but never fire a Telegram alert, and how the scan schedule + day-boundary gating interact.
---

# Silent alert coverage gaps

A live setup can show on the dashboard (row inserted for track-record honesty) yet
NEVER fire a Telegram alert. Diagnose by comparing a signal's `entry_time` to the
insert time encoded in its id (`SYMBOL_<Date.now()ms>`): a large gap means the row
was created by a LATER scan that carried the setup forward, and carry-forward inserts
are alert-suppressed because their entry bar is a prior calendar day.

**The core trap:** alerts only fire for signals whose trigger bar is the same ET
calendar day (lockstep with "Today's Signals"). `detectCurrentSignal` carries an
in-trade setup forward with its ORIGINAL entry_time. So ANY setup not *scanned and
inserted on its own formation day* is lost forever — next morning it's a prior-day
signal and the alert is silently suppressed. Two concrete causes seen in prod:

## 1. SL cooldown straddling the close
After a stop-loss, new signals for that ticker are suppressed for a cooldown window
(`recentSL` check in scanner.ts). If a ticker stops out and re-signals the same day,
a long cooldown can block every remaining scan until the close → carried forward next
day → never alerts. The cooldown was 6h (too long: blocked legit ~3h-later re-entries
like AMZU/GGLL); shortened to 2h. **Why:** anti-whipsaw must be short enough that a
genuine same-session re-entry still gets scanned before 4:00 PM ET.

## 2. Closing-bar coverage gap (the bigger one)
The auto-scan (node-cron, :00/:30) ran only `9:30 ≤ ET < 16:00`. The final 30m bar
(3:30–4:00 PM ET) only *completes* at 4:00 PM, and the 4:00 tick was skipped as
"outside market hours" — so the closing bar was never scanned same-day. A signal on
the last bar (e.g. MSTR, whose prior trade had WON so no cooldown applied) first
appeared at the next 9:30 scan → prior-day → suppressed. **Fix:** added one post-close
catch-up scan at exactly 16:30 ET (`etHour===16 && etMinute===30`), 30 min after close
so Polygon has finalized the bar. **How to apply:** any change to the scan window must
still cover the bar that completes at the session close, or closing-bar signals are
silently dropped. Don't scan at 16:00 sharp — the just-closed bar may not be finalized.

Both fixes ship together; either alone leaves one class of missed alerts.

## Current resolution: same-day gate, catch-up scan is the safety net
The alert gate is **same ET trading day** (`freshSignalSince`, see
`telegram-alert-freshness.md`) — a prior-day carry-forward is inserted but NOT alerted.
An earlier experiment widened the gate to a multi-day "actionability window" so blocked
setups still alerted next session, but that produced misleading next-morning
re-announcements (ORCL/ARM "why did this fire this morning?"), so it was reverted.
With same-day gating, the **2h cooldown + 16:30 ET closing-bar catch-up scan are now the
primary guarantee** that a genuine same-day setup is recorded+alerted on its own day
(not a window). Residual gap (outage across the close, or a cooldown blocking even the
16:30 scan) is silently suppressed by design — the user prefers that over stale alerts.
