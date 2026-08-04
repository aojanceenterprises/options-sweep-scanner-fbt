---
name: Flash Discount tier rename
description: The old "spikedown" tier is now called "flash" everywhere — DB, backend, frontend.
---

## Rule
"Spikedown" was renamed to "Flash Discount" at user request. All new code must use `"flash"` as the tier string.

**Why:** User wanted a better brand name. "Flash Discount Options" is the play when SPY/QQQ flush.

## What was changed
- `DiscountTier` type in discount-scanner.ts: `"flash"` (was `"spikedown"`)
- `classifyTier()` returns `"flash"` for index ETF dip plays
- Route TierEnum, computeTargets, dashboard counts all use `"flash"`
- Frontend TIER_LABEL: `flash: "⚡ FLASH"`, TIER_VARIANT reuses `"spikedown"` badge styling
- `computePeriodStatus` in opportunity-row.tsx uses `tier === 'flash'`
- DB rows: all `tier='spikedown'` rows migrated to `tier='flash'` (887 rows)

## Flash targets (same as old spikedown)
T1 +30%, T2 +75%, T3 +150% — 1-14 DTE snap-back play on index ETF flush

## How to apply
Any reference to "spikedown" in new code is a bug. Use "flash".
