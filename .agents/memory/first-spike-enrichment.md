---
name: Options flow first-spike enrichment
description: How the "Since" column on High Conviction Order Flow gets its timestamps — 2-pass Polygon lookup for exact spike minute, not snapshot timestamps.
---

# Options flow first-spike enrichment

## The rule
`detectedAt` on each `FlowEntry` = the **exact minute** the peak-volume bar hit on that contract. Two-pass lookup:

1. **Daily bars** (60-day lookback, `/v2/aggs/.../range/1/day`) → find the day with highest single-day volume (min 100 contracts). This is the peak accumulation day.
2. **1-minute bars** for that day (`/v2/aggs/.../range/1/minute`) → find the peak-volume minute. Gives intraday precision.

Result: timestamps like "9:30a" (market open block), "2:47p" (afternoon sweep), "Aug 4 10:56a" (older position).

**Why:** `day.last_updated` = last-trade time (always today for active contracts, useless). `v3/trades` is NOT_AUTHORIZED on Starter plan. BUT `v2/aggs/.../range/1/minute` IS authorized on Starter plan — minute bars give real intraday precision without a plan upgrade.

## How to apply
- `enrichWithFirstSpikeDate(entries, todayISO)` in `options-flow-scanner.ts` — call with ONLY dominant contract entries from computed signals (~200–700). NOT all 49K raw scan entries.
- In-memory cache keyed by contractTicker + trading date; resets daily. Second+ calls in same session: ~47ms observed.
- Called from the signals route handler (`/discount-options/signals`) AFTER `computeSignals()`.
- `latestDetectedAt` on `FlowSignal` = MIN(detectedAt) across dominant contracts = earliest spike time in the cluster.
- Frontend `formatDetectedDate`: midnight UTC = daily-bar fallback (no time shown); non-midnight = intraday precision (show time). Renders as "9:41a", "Yest 2:47p", "Aug 4 10:56a".

## Performance (observed)
- First load after server restart: ~17s (8s scan + 9s 2-pass enrichment for ~600–700 contracts at 25 concurrent / 100ms delay).
- Subsequent loads within 5-min scan cache: ~47ms.
- Enrichment runs only for dominant signal contracts — not the full scan universe.

## Limits
- `v3/trades` (tick-level data) is NOT_AUTHORIZED on Starter plan.
- 1-minute bars = finest resolution available. Peak-minute bar = closest proxy for "when the block hit."
- Min 100 contracts/day threshold filters noise; below that, falls back to `day.last_updated`.
