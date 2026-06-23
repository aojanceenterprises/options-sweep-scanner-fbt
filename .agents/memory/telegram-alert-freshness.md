---
name: Telegram alert gating
description: When a live Telegram signal alert fires, and how duplicate-alert spam is prevented now that the gate is an actionability window (not a same-day filter).
---

# Telegram alert gating

Telegram "new signal" alerts are sent from `runScan` (`_runScanImpl` in scanner.ts)
when a brand-new live trade is recorded. We alert on **every genuinely-new actionable
trade**, including setups that were blocked on their formation day (SL cooldown, or
the 3:30–4:00 PM closing bar) and only became recordable at the next session.

**The single alert gate is actionability**, not "entry bar is today":
`alertAgeMs = scannedAt − signalEntryTime` must be in `[0, ALERT_MAX_AGE_MS]`.
`ALERT_MAX_AGE_MS` defaults to 4 days (env override `BDT_ALERT_MAX_AGE_HOURS`) — wide
enough that a Friday-blocked setup still pings at Monday's open, but it excludes stale
multi-day carried-forward setups (entering at a days-old price isn't a "go"). Suppressed-
as-too-old inserts are logged with `ageHours`.

**Why the old "entry today / 24h freshness" gate was replaced:** it was a blunt proxy
for "freshly fired, not carried-forward." `detectCurrentSignal` carries an in-trade
setup forward with its ORIGINAL entryTime, so the old gate dropped legitimate setups
that simply couldn't be recorded on their own day (cooldown into the close, or the
unscanned closing bar) — they were inserted next morning and never announced. The user
requirement is explicit: alert on ANY new signal — "if the strategy says go, we go."

## What prevents duplicate-alert spam now (no day-boundary needed)

The dedup is structural, not time-window-based:

1. **One-at-a-time active-row check (primary, drift-proof):** before insert, if ANY
   `status='active'` row exists for the ticker, the scan returns early — no insert, no
   alert. Keyed on STATUS, not entryTime, so it survives server restarts / Polygon bar
   drift that shift the detected entryTime. This is why a still-open trade (or a
   reconcile-reopened lost→active row) is never re-alerted.
2. **`sameCandle` exact-bar dedup:** no re-insert of a row with the same (symbol, entryTime).
3. **detectCurrentSignal only returns CURRENTLY in-trade setups** — a closed trade can
   never be re-detected and re-alerted.
4. **`_scanActive` concurrency guard:** serializes the cron auto-scan and the Force Scan
   button so two simultaneous runs can't both insert+alert the same ticker.
5. **2h SL cooldown** (`recentSL` on `status='lost'`) throttles same-ticker re-entry.

The removed per-ticker "already alerted today" query is no longer needed: items 1–4
cover same-trade duplicates, and a genuine same-day re-entry (previous trade closed +
cooldown elapsed) is a NEW trade the user wants alerted.

## Dashboard lockstep (must stay matched)

`/snapback/signals/hot` and the dashboard `hotSetups` count filter
`entryTime >= now − ALERT_MAX_AGE_MS` — the SAME window the alert gate uses. **Rule:**
if the alert window changes, these change with it (they import `ALERT_MAX_AGE_MS` from
scanner.ts), or alerts and the dashboard will disagree again (alert fires but the setup
isn't visible under "Today's Signals").
