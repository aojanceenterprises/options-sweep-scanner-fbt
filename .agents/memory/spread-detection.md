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

## Correction 1 Fixes (post-session-1 corrections)
Three exclusion layers in the pipeline:
1. **CANCEL_CORRECTION** (201–208): excluded from dollar metrics in sweep-analysis.ts.
2. **Stock-option combos** (237–245): excluded from `blockVolumeDollars` in sweep-analysis.ts. Option leg of covered calls/collars is not directional conviction. 93 contracts had these codes in today's tape.
3. **Unpaired MULTI_LEG haircut**: Pass 3 in `runSpreadNetting` — any MULTI_LEG print that failed Method A pairing gets 75% of its notional removed (25% kept). Applied AFTER spread-netting via `haircutSavings = unpairedMLGross × 0.75`. `detectSpreads()` now returns `{ structures, pairedMLPrints }` to identify paired vs unpaired prints.

**Why:** Exchange-declared MULTI_LEG prints that don't find a partner are straddle/calendar/ratio legs outside our same-bucket grouping — definitionally NOT outright conviction; counting at full gross was backwards.

**How to apply:** Pass 3 runs for every contract in every group regardless of spread detection. Always check `pairedMLPrints` from `detectSpreads()` to gate the haircut.

## Method A Size Threshold Note
Method A has NO minimum lot-size filter (unlike Method B's 100-lot floor). 1-lot MULTI_LEG prints DO pair. This is correct behavior (exchange tags them as spread legs regardless of size) but produces many tiny structures in the logs. Dollar impact is minimal.

## Live Baselines (2026-08-13, post-correction-1)
- Signal count: 132 (was 147 before combo/haircut fixes — 15 signals no longer clear $100K floor).
- 128 contracts where effective ≠ gross; 5 changed by haircut only (no spread detected).
- Total gross removed: $62.23M (vs $7.84M before combo exclusion — combo fix is the main driver).
- 93 contracts had stock-option combo codes on the tape (now excluded from institutional premium).
- Top-5 unchanged: AI (58), ON×2 (50), TXN (44), AFRM (43).
- `flow_r_distribution` TRUNCATED on 2026-08-13 — 5-session pooling clock restarts from this date.

## Correction 2 — AAPL $335/$330 Investigation (2026-08-13)
These are **ITM puts** (AAPL 2026-08-21 PUT signal). AAPL spot = $304.64.
- $330 put: 25.4 pts ITM (closer to spot). $335 put: 30.4 pts ITM (deeper).
- My code: "puts: higher strike = long" (debit-bear-put convention) → $335 = LONG ✓ per convention.
- Dollar reconciliation: $335 is pricier (more intrinsic) → $335 matched gross ($7.9M) > $330 ($6.4M). Ratio 1.24 ≈ 30.4/25.4 price ratio. **Reconciles correctly for ITM puts.**
- Open question: "ATM-proximity = bought" would give $330 as LONG (closer to $304.64). "Debit-spread = higher strike put" gives $335 as LONG. These agree for OTM puts, disagree for ITM puts. Currently using debit-spread convention. Awaiting user decision.

## sweep-analysis.ts Changes
Added `sweepConfirmed: boolean` and `multiLegSeen: boolean` to `SweepAnalysisResult`. The cancel-correction fix moved all dollar-metric accumulation inside `if (!isCancel)` guards.

## Frontend (signals.tsx)
- `SpreadInfoData` type + new fields on `ContractData`: `spreadInfo`, `isSpreadShortLeg`, `sweepConfirmed`, `effectiveBlockVolumeDollars`.
- `SignalData` has `sweepConfirmedCount?: number`.
- ContractDrillDown shows ISO✓ badge, SPREAD/MULTI-LEG badge with "net $Xk of $Ym spread" or "sold vs $N" for short legs, method label "exch-confirmed" / "timing-inferred", ambiguity "?".

**Why:** Brief specified 4-part pipeline; Part 1 = mapping table, Part 2 = detection, Part 3 = scoring netting, Part 4 = acceptance test. All pass.
**How to apply:** Any future change to institutional premium calculation must route through `effectiveBlockVolumeDollars ?? blockVolumeDollars` — not raw `blockVolumeDollars`. Short legs are excluded; structures count as 1 institutional order.
