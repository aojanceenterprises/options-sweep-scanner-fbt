---
name: Phantom stop-loss from whole-day quote range
description: Why live trades booked stops they never hit, the rule that prevents it, and the SL/TP alert policy.
---

# Phantom stop-loss from whole-day quote range

## Rule
The live-trade intraday safety net (`updateActiveSignals`) must NOT judge an SL/TP hit
from `quote.dayHigh` / `quote.dayLow` when the trade was entered earlier the SAME
calendar day. Those are whole-session extremes that include price action BEFORE entry.
For a same-day entry, judge a live hit only by the CURRENT price (`quote.price`). The
full-day range is safe only when the entry bar is from a PRIOR day (the whole session is
then genuinely post-entry). The same rule applies to the new-signal "TP already hit"
stale-skip guard in the scan path.

**Why:** A mid-session entry far above the morning's low would book an instant phantom
stop the moment it opened. Proven: SPCX entered $161.19 (stop $148.29); real post-entry
30m bars bottomed at $150.72 — it NEVER touched the stop, yet was booked lost -8% thirty
minutes after entry. The user saw "DIDNT HIT" on the chart.

**How to apply:** completed post-entry bars (`time > entryTime`) are always safe to walk.
The safety net only fills the currently-forming bar; use current price for same-day
entries. Already-booked phantom rows are repaired by `reconcileLiveSignals`
(completed-bars-only, honest stop-first) — never from the quote path. Run it after a
deploy to clean prod rows (prod data is separate from dev).

## "-18%" stale stops are not a live bug
Old SL hits at stops wider than the current cap (e.g. RKLB/SLV showing -18% when their
configs are now 12%/8%) are LEFTOVER positions opened under the pre-cap book; their
stored `stopLoss` is frozen at the old level and only closes now. New signals already
use the current capped configs. To purge them, reconcile/re-seed.

## Alert policy: setup-only
SL/TP "trade closed" Telegram alerts are OFF by default (gate `SEND_TRADE_CLOSE_ALERTS`,
env `BDT_SEND_CLOSE_ALERTS=1` to re-enable). Only setup/entry alerts fire. Trades still
close internally so the dashboard track record stays honest — just no win/loss pings.
