---
name: Institutional Flow Score v2
description: v2 pipeline architecture, performance notes, and calibration data from the first live run.
---

## v2 Architecture

Detection primitive changed: **$100K notional single print** (blockPrintDollars ≥ $100K) replaces spikeRatio breadth gate.

### Signal formation (computeSignalsV2)
- Pre-filter: `approxPremium ≥ $100K` (lossless — no sub-$100K contract can hold a $100K print)
- Institutional gate: `blockPrintDollars ≥ $100K` → `isInstitutional = true`
- Emit when: `instDomPremium ≥ instOppPremium × 2` and `instDomPremium > 0`
- Removed: spikeRatio ≥ 1.0 gate, multi-strike requirement (≥2)

### Score formula (computeFlowScoreV2)
```
raw   = ((skew + concentration) / 2) × relSize × otmMult
score = round(clamp(raw / 1.50, 0, 1) × 100)

skew         = min(instDomPremium / instOppPremium / 10, 1.0)  [1.0 when instOppPremium=0]
concentration = largestSinglePrintDollars / instDomPremium    [0.5 if printsTruncated]
relSize       = log10-scale(r / FLOOR) / log10(CAP / FLOOR)  [0.25 if chainTruncated]
otmMult       = 1 + 0.5*(1 − e^(−effOtmATR/1.5))  [plateau 1.0→1.5; floor 0.2 for ITM]
```

### Provisional constants (to be calibrated in task #14)
- `V2_REL_SIZE_FLOOR = 0.001` (0.1%)
- `V2_REL_SIZE_CAP   = 0.10`  (10%)
- `V2_THEORETICAL_MAX = 1.50`

**FLOOR is at p50 of the live r distribution → half the signals get relSize=0.**
Must be lowered to ~p20 in calibration.

### Handler enrichment order (v2 — different from v1)
1. `enrichWithTrades(enrichCandidates, todayISO, { skipOriginDay: true })`
   — pre-formation, $100K+/DTE≤30/ITM≥-10% filter, ~1800 contracts, pass 2 only
2. `computeSignalsV2(scan.flows, scan.perTickerCoverage)` — formation with institutional gate
3. `enrichWithTrades(dominantEntries, todayISO)` — full pass on dominant only (~200 contracts); pass 2 is cache hit; pass 1 (origin day) does new work
4. `enrichWithFirstSpikeDate(dominantEntries, todayISO)` — inferred fallback

**Why:** v2 institutional gate requires print data before formation. The pre-formation enrichment skips pass 1 (origin day) to avoid 60-day daily-bar lookups across 1800 contracts.

### scoreBasis field
- `"FULL"` — chainOpenValue and print data complete; relSize/concentration computed correctly
- `"PARTIAL"` — chainTruncated OR printsTruncated; uses conservative fixed substitutions

## Live r Distribution (first live run, August 2026, n=33 non-truncated signals)

| percentile | r value | %      |
|-----------|---------|--------|
| min       | 0.000119| 0.012% |
| p10       | 0.000276| 0.028% |
| p20       | 0.000494| 0.049% |
| p50       | 0.001039| 0.10%  |
| p80       | 0.005586| 0.56%  |
| p95       | 0.022982| 2.30%  |
| max       | 0.103764| 10.38% |

**Calibration recommendations for task #14:**
- FLOOR: move to p20 ≈ 0.0005 (0.05%)
- CAP: move to p95 ≈ 0.023 (2.3%), or keep at 10% and rely on log scale spreading

## Performance Notes

- Pre-formation enrichment (1852 contracts, TRADES_CONCURRENCY=25, skipOriginDay=true): ~153s cold
- Total first-request latency: ~172s cold; cached calls are much faster
- v1 first-call was ~115s (796 dominant contracts, full pass)
- TRADES_CONCURRENCY raised 10→25; trades pages are heavier than agg pages but Polygon Developer plan has no hard rate limit

## Universe (v2)
- 114 single-name equities (down from 147 including ETFs)
- 33 instruments purged: 32 ETFs/ETPs (XLF, QQQ, SPY, etc.) + GOOG duplicate (GOOGL kept)
- `isExcludedInstrument()` guard added — warns if excluded ticker accidentally re-added
- hitPageLimit: 28 tickers after purge (was 35 before)

## chainOpenValue
- Computed in `scanOneTicker` as `Σ(OI × contractPrice × 100)` over all scanned contracts
- SQ returned chainOpenValue=0 (price fetch failure on one run — transient)
- Wide chains (NVDA, TSLA, AAPL, META, etc.) hit page limit → chainTruncated=true → scoreBasis=PARTIAL
