---
name: Options flow audit fixes (Aug 2026)
description: Audit findings and fixes applied to the sweep/block detection system.
---

# Options Flow Audit Fixes

## Finding 1 (CRITICAL) — Day mismatch: partially fixed (plan-constrained)
Polygon Developer plan: v3/trades for TODAY returns NOT_AUTHORIZED (data finalized after
market-close processing, possibly next morning). Yesterday's date returns DELAYED.

**Root cause confirmed:** Pass 1 (daily bars) never selects today (today's bar absent from aggs
during live hours). Previously: fetched peak-day trades, used as composition. Bug: peak day could
be weeks ago, combined with today's premium → garbage blockPct.

**Fix applied:** 
1. Peak-day trades still fetched (only option on Developer plan).
2. `COMPOSITION_STALE_DAYS = 2`: if peak day > 2 calendar days before today, suppress
   blockPct/RETAIL_DISTRIBUTED to zero (stale stats not presented as today's activity).
3. `compositionDayISO` added to cache/FlowEntry — tracks which day the composition used.
4. `originDayISO` surfaced in UI as "built [date]" when different from today.

**Full fix (when plan allows today's trades):** Pass 2 should always fetch todayISO.
Currently blocked by NOT_AUTHORIZED response. Re-test when plan upgraded or when
Polygon confirms next-day processing timeline.

## Finding 3 (HIGH) — dominantPremium description: fixed
dominantPremium = contracts with spikeRatio ≥ 1.0, NOT "≥100-lot spike contracts".
The 100-lot threshold is the block/institutional threshold, unrelated to signal qualification.

## Finding 4 (MEDIUM) — timeValue uses refPrice: fixed
`timeValue = max(0, refPrice - intrinsic)` not `lastPrice`.
`refPrice` = vwap-preferred; `lastPrice` = day.close which can be stale.
The $0.05 hard gate (keep/drop) must use the most reliable price.
`lastPrice` kept for display only.

## Finding 5 (MEDIUM) — Trades truncation flag: fixed
`fetchTrades` now returns `{ prints, truncated }`.
`truncated = true` when pages >= MAX_PAGES and next_url still set.
Sort is ascending (oldest→newest) so truncation removes end-of-day, not morning sweep.
RETAIL_DISTRIBUTED is suppressed when prints are truncated.

## Finding 6 (MEDIUM) — blockPct clamped at 100: fixed
Numerator (actual print prices) can exceed denominator (VWAP × dayVolume) when
institutions print above session VWAP. Clamped at 100 for display; raw values stored.

## Finding 7b — latestDetectedAt renamed: fixed
Renamed `latestDetectedAt` → `firstSweepStartMs` everywhere (interface, route, frontend).
The field holds the EARLIEST sweep start, not the latest — the old name was a bug waiting to happen.

## Finding 7c — RETAIL_DISTRIBUTED rollup: fixed (premium-weighted)
Old: `contracts.some(c => c.isRetailDistributed)` — any one retail contract flagged the signal.
New: `retailPremium > dominantPremium * 0.5` — only flag when retail contracts are majority of premium.
A $40K retail contract in a $2M institutional signal no longer flags the whole setup.

## Finding 2 (CRITICAL) — Session B (bi-directional scan + integrity flags): PENDING DECISION
The SOXL-class coverage gap (sort=strike_price ASC, 750-contract cap misses opposing side
on wide chains) is NOT fixed. Decision: build Session B now or document the limitation.
Until resolved, signals on wide chains (SOXL, SPY, QQQ) may show inflated premiumRatio.

**Why:** 3 deferred items:
- Bi-directional ATM-anchored fetching
- validateSignal() + 5 integrity flags (COVERAGE_GAP, THIN_OPPOSING, etc.)
- Confidence tiers (VERIFIED / REVIEW / NOISY)
- Per-expiry ATM IV for conviction score (Issue 6, bearish signals ~20-40% discounted)
