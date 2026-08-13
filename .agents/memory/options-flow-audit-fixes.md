---
name: Options flow audit fixes (Aug 2026)
description: Audit findings and fixes applied to the sweep/block detection system.
---

# Options Flow Audit Fixes

## Finding 1 (CRITICAL) — Day mismatch: FULLY FIXED
**Root cause of NOT_AUTHORIZED:** Timezone bug. Server runs UTC; `new Date().toISOString()` at
11 PM ET returns the NEXT UTC date (e.g., "2026-08-13" when ET trading day is "2026-08-12").
Polygon rejects a date with no US market activity. A1 diagnosis confirmed Developer plan DOES
give 15-min delayed access to today's full session — it was never a plan limitation.

**A1 test results (confirmed working):**
- `timestamp.gte=2026-08-12&timestamp.lte=2026-08-12` (ET date) → `DELAYED`, results present ✓
- Nanosecond range for session (open→close) → `OK`, results present ✓
- `timestamp.gte=2026-08-13` (UTC date, future from ET perspective) → `NOT_AUTHORIZED` ✗

**Fix:** `getEtDate()` utility in `et-date.ts` (uses UTC-4 year-round approximation).
Two-concern split properly implemented:
- Pass 1 (daily bars) → `originDayISO` ONLY — "built [date]" label, no trades fetch
- Pass 2 → fetches `todayISO` (ET date) for ALL composition + sweep timing
No staleness workaround needed — composition is always today's.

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
