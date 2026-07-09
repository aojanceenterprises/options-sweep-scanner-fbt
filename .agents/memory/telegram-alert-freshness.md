---
name: Telegram alert gating
description: When a live Telegram signal alert fires — same-ET-day freshness gate — and how duplicate-alert spam is prevented structurally.
---

# Telegram alert gating

Telegram "new signal" alerts are sent from `runScan` (`_runScanImpl` in scanner.ts)
when a brand-new live trade is recorded.

## The gate: same ET trading day (freshness)
A setup only alerts as "just fired" when its trigger bar belongs to the **current ET
trading day** (America/New_York). The row is ALWAYS inserted (it's a real open position
the dashboard must show); only `sendSignalAlert` is gated. Gate:
`signalEntryTime >= freshSignalSince(scannedAt)`, where `freshSignalSince` returns
**ET-midnight-today** (`startOfEtDay`). Suppressed carry-forwards are logged.

Escape hatch: `BDT_ALERT_PRIOR_DAY=1` restores the legacy rolling window
(`BDT_ALERT_MAX_AGE_HOURS`, default 96h). Default OFF.

**Why same-day, not a rolling hour window:** a prior-session setup carried forward and
re-announced at the next morning's open is misleading and not actionable — the entry
price is hours/days stale. Real incident: ORCL & ARM both signaled ~1:30pm ET one day
and got re-blasted as "just fired" at the next 9:30am open. A rolling hour window can't
fix this — a yesterday-1:30pm setup is only ~20h old at the next open and slips through
any sane hour cap, so you MUST compare ET calendar days. (This reverses an earlier
"actionability window" experiment that intentionally alerted prior-day setups; the user
found those next-morning re-announcements wrong.)

**Trade-off (intentional):** a setup that genuinely can't be recorded on its own
formation day (outage spanning the close, or a cooldown that blocks every scan incl. the
16:30 ET catch-up) is carried forward and now SILENTLY inserted — no alert. The user
prefers missing that rare case over getting stale morning alerts. The 2h SL cooldown +
16:30 ET catch-up scan (see `alert-coverage-gaps.md`) exist precisely so genuine
same-day setups ARE recorded+alerted on their own day and don't fall into this gap.

## What prevents duplicate-alert spam (no day-boundary needed for dedup)
The dedup is structural, not time-window-based:
1. **One-at-a-time active-row check (primary, drift-proof):** before insert, if ANY
   `status='active'` row exists for the ticker, the scan returns early — no insert, no
   alert. Keyed on STATUS, not entryTime, so it survives restarts / Polygon bar drift.
2. **`sameCandle` exact-bar dedup:** no re-insert of a row with the same (symbol, entryTime).
3. **detectCurrentSignal only returns CURRENTLY in-trade setups** — a closed trade can
   never be re-detected and re-alerted.
4. **`_scanActive` concurrency guard:** serializes cron auto-scan and Force Scan.
5. **2h SL cooldown** (`recentSL` on `status='lost'`) throttles same-ticker re-entry.

## Burst delivery: serialized queue + 429 retry (never drop an alert)
Telegram allows ~1 msg/sec per chat. When many signals fire on one scan tick (real
incident: 12 at once, CAT's entry alert got a 429 `retry_after` and was silently lost),
concurrent fire-and-forget sends WILL be rate-limited. Defense in telegram.ts:
1. **All sends serialize through an in-module promise queue** with a ~1.1s gap — bursts
   never collide. Queue tail is `.catch(() => {})`-protected so one failure can't wedge
   later sends.
2. **429s honor `parameters.retry_after`** (bounded 1–30s) with up to 3 attempts;
   network errors back off and retry too.
3. **Each fetch has a 15s AbortSignal timeout** — because sends are serialized, one hung
   request would otherwise stall every later alert.
**Rule:** never bypass the queue with a direct fetch to Telegram, and keep callers
fire-and-forget (`.catch` logged) so scanning is never blocked by alert delivery.

## Dashboard lockstep (must stay matched)
`/snapback/signals/hot` and the dashboard `hotSetups` count both use the exported
`freshSignalSince()` from scanner.ts — the SAME source of truth the alert gate uses.
**Rule:** if the freshness gate changes, these follow automatically (single helper);
never reintroduce a separate window here or alerts and "Today's Signals" will disagree.
