---
name: Options flow first-spike enrichment
description: How the "Since" date column on the High Conviction Order Flow page gets its values — Polygon daily aggs, not snapshot timestamps.
---

# Options flow first-spike enrichment

## The rule
`detectedAt` on each `FlowEntry` = the calendar day with the **highest single-day volume** (from a 60-day lookback, min 100 contracts). This represents "when the big order hit" — the peak accumulation day, not the first small print and not the most recent trade.

**Why:** `day.last_updated` in the snapshot = last-trade timestamp (shows today for anything still active). First-bar approach shows when accumulation started (not what the user wants — they want the spike day). Max-volume bar = the day the institutional block landed. `last_trade.sip_timestamp` is NOT_AUTHORIZED on the current Polygon Starter plan. Daily aggs (`/v2/aggs/.../range/1/day`) DO work on Starter plan and give the full volume-per-day history.

## How to apply
- `enrichWithFirstSpikeDate(entries, todayISO)` in `options-flow-scanner.ts` — call with ONLY dominant contract entries from computed signals (~200–600 entries). NOT all 49K raw scan entries.
- In-memory cache keyed by contractTicker + trading date; resets daily. Second+ calls in same session are instant (28ms observed).
- Called from the signals route handler (`/discount-options/signals`) AFTER `computeSignals()`.
- `latestDetectedAt` on `FlowSignal` is recomputed as MIN(detectedAt) across dominant contracts = "when was this position first established."

## Performance
- First load after server restart: ~20s (8s Polygon snapshot scan + 12s enrichment for ~600 contracts at 25 concurrent / 100ms delay).
- Subsequent loads within 5-min scan cache: ~29ms.
- Enrichment runs only for dominant signal contracts — not the full scan universe.

## Limits
- Individual trade timestamps (exact intraday time): requires Polygon Options Basic (~$79/mo). `last_trade.sip_timestamp` is NOT_AUTHORIZED on Starter plan.
- First-spike threshold of 100 contracts filters retail noise; positions that accumulate exclusively in < 100 lot increments will show `day.last_updated` instead.
