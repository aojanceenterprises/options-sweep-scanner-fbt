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

## Resolution: actionability window replaces the same-day gate
The deeper rule ("any setup not scanned+inserted on its formation day is lost forever")
was removed at the source: the alert gate is now an actionability window
(`ALERT_MAX_AGE_MS`, default 4 days) instead of "entry bar is today", so a setup blocked
on its formation day still alerts at the next session. Duplicate-alert spam is prevented
structurally (one-at-a-time active-row check + sameCandle + concurrency guard), not by the
day boundary. See `telegram-alert-freshness.md` for the full gating model. The 2h cooldown
and 16:30 ET closing-bar scan remain — they reduce how often a setup is blocked in the
first place; the window is the backstop that catches whatever still slips to next session.
