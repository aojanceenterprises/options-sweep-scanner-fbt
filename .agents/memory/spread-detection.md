---
name: Spread Detection & OPRA Condition Code Mapping
description: OPRA code categories, Method A/B spread detection, effective premium netting pipeline, and acceptance-test baselines.
---

## OPRA Code Categories (15 observed in live data)
- REGULAR: 209, 227, 229, 231
- SWEEP (ISO-confirmed): 219, 228
- MULTI_LEG (spread legs): 232, 233, 234, 235, 236, 239
- OTHER (stock+option combos, do not net): 237, 240, 241
- CANCEL_CORRECTION: 201–208 (in reference; not seen in live data yet)

Static table lives in `lib/opra-conditions.ts`. 33 full codes + helpers.

## Pipeline Architecture
1. `enrichWithTrades` populates `rawPrints: PrintRecord[]` in `TradesCacheEntry` (alongside `todayResult`).
2. `runSpreadNetting(enrichCandidates, getContractRawPrints)` runs in `index.ts` **after** step 1 enrichment, **before** `computeSignalsV2`.
3. Results stamped on FlowEntry: `effectiveBlockVolumeDollars`, `effectiveBlockPrintDollars`, `isSpreadShortLeg`, `spreadInfo`, `sweepConfirmed`.
4. `computeSignalsV2` reads `effectiveBlockPrintDollars ?? blockPrintDollars` for the $100K gate and `effectiveBlockVolumeDollars ?? blockVolumeDollars` for `instDomPremium`.

## Spread Detection Methods
- **Method A** (primary): Exchange-confirmed via MULTI_LEG codes — any print with OPRA code in {232,233,234,235,236,238,239,246} on different strikes of same (symbol, expiry, contractType) within 100ms + 10% size match.
- **Method B** (fallback): Timing inference — non-MULTI_LEG prints ≥100 lots on different strikes, within 100ms + 10% size.

## Netting Logic
- Long leg (closer to ATM per debit-spread convention): `effBlock = unmatched + netPremium`; `effPrint = max(unmatchedMax, netPremium)`.
- Short leg (financing): `effBlock = unmatched`; `effPrint = unmatchedMax`.
- Ambiguous (net < 5% of gross, same strike, etc.): `netPremium = 0.25 × gross`; flagged `ambiguous: true`.

## CANCEL_CORRECTION Fix (bonus correctness fix)
`sweep-analysis.ts` now excludes CANCEL_CORRECTION prints from `blockVolumeDollars` and `maxPrintDollars`. Previously, canceled prints inflated institutional premium counts.

## Live Baselines (2026-08-13 first run post-TRUNCATE)
- 297 spread-detected contracts; 271 ISO-confirmed contracts.
- 109 contracts where effective ≠ gross (netting had material impact).
- Top signals: AI (score 58), ON×2 (50), TXN (44), AFRM (43).
- `flow_r_distribution` TRUNCATED on 2026-08-13 — 5-session pooling clock restarts from this date.

## sweep-analysis.ts Changes
Added `sweepConfirmed: boolean` and `multiLegSeen: boolean` to `SweepAnalysisResult`. The cancel-correction fix moved all dollar-metric accumulation inside `if (!isCancel)` guards.

## Frontend (signals.tsx)
- `SpreadInfoData` type + new fields on `ContractData`: `spreadInfo`, `isSpreadShortLeg`, `sweepConfirmed`, `effectiveBlockVolumeDollars`.
- `SignalData` has `sweepConfirmedCount?: number`.
- ContractDrillDown shows ISO✓ badge, SPREAD/MULTI-LEG badge with "net $Xk of $Ym spread" or "sold vs $N" for short legs, method label "exch-confirmed" / "timing-inferred", ambiguity "?".

**Why:** Brief specified 4-part pipeline; Part 1 = mapping table, Part 2 = detection, Part 3 = scoring netting, Part 4 = acceptance test. All pass.
**How to apply:** Any future change to institutional premium calculation must route through `effectiveBlockVolumeDollars ?? blockVolumeDollars` — not raw `blockVolumeDollars`. Short legs are excluded; structures count as 1 institutional order.
