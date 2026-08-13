---
name: Institutional Flow Score v2
description: v2 score formula, constants, calibration state, r distribution logging, adaptive page budget
---

## Formula (v2)
raw = ((skew + concentration) / 2) × relSize × otmMult
score = round(clamp(raw / 1.50, 0, 1) × 100)

- skew = min(instDomPremium / instOppPremium / 10, 1.0); instOppPremium=0 → 1.0
- concentration = largestSinglePrintDollars / instDomPremium; PARTIAL override → 0.5 when printsTruncated
- relSize = log10 scale on r = instDomPremium / chainOpenValue; FLOOR/CAP below
- otmMult = monotonic plateau 1.0→1.5 for OTM; floor 0.2 for ITM

## PROVISIONAL Constants (must re-derive after 5 sessions)
Set 2026-08-13, n=33 FULL-basis signals:
- V2_REL_SIZE_FLOOR = 0.0005  (p20 ≈ 0.000494)
- V2_REL_SIZE_CAP   = 0.023   (p95 ≈ 0.022982)

**Why:** FLOOR=0.001 (prior) sat at p50 → 94/95 signals scored Low (relSize=0).

## relSize PARTIAL rule (critical)
- chainTruncated → chainOpenValue is an underestimate → r is a MODEST OVERESTIMATE.
- Use actual truncated chainOpenValue anyway. NEVER substitute a constant (old 0.25 is dead).
- PARTIAL badge discloses uncertainty to UI.
- chainOpenValue=0 (price fetch failed) → relSize=0.

## r Distribution Logging
Table: `flow_r_distribution` — inserts for FULL-basis signals only (PARTIAL excluded; their r overestimates).
Columns: symbol, expiry, direction, tradingDate, r, instDomPremium, chainOpenValue, convictionScore, scannedAt.
Fire-and-forget in the /signals handler (non-fatal on failure).
Re-derive FLOOR/CAP after 5 trading sessions:
  SELECT percentile_cont(0.20) WITHIN GROUP (ORDER BY r),
         percentile_cont(0.95) WITHIN GROUP (ORDER BY r)
  FROM flow_r_distribution;

## Adaptive Page Budget
- _wideTickerSet: module-level Set<string>, tickers that hit hitPageLimit last scan.
- Updated at END of runFlowScan (replaces, never accumulates).
- Wide tickers get WIDE_TICKER_MAX_PAGES=5 per side; default is MAX_PAGES_PER_SIDE=3.
- First scan after restart: wideTickerSet empty (all tickers get 3 pages), but builds immediately.
- 2026-08-13 first run: 0 wide (first call), then 29 wide tickers registered for next scan.

## Price Fetch Retry
- After batch pre-fetch, any ticker with no price gets one individual retry with 500ms backoff.
- If retry also fails: ticker excluded this cycle (no stale anchor), logged as WARN.
- SQ fails transiently (Polygon Developer plan data gap); expected ~1/114 per scan.

## Calibration Review Page
- URL: /calibration (discount-options app)
- API: GET /api/discount-options/calibration
- Returns top-15 by new score with full decomposition (r, skew, concentration, otmMult, relSizeNew, relSizeOld, scoreNew, scoreOld, rankOld, basis)
- Old constants used for comparison: FLOOR=0.001, CAP=0.10
- Cold-start latency: ~190s (same as /signals); warm cache: <1s

## Detection Primitive
blockPrintDollars ≥ $100K — single institutional print notional (size × price × 100).
Multi-strike and spikeRatio gates removed. Signal = ≥1 institutional contract on dominant side.

## Score Labels
0–39 Low | 40–59 Moderate | 60–79 Strong | 80–100 Extreme

## Calibration Review — Corrected Observations (2026-08-13)
Engineer signed off; two narratives in the original session report were wrong and corrected:

**QCOM was promoted, not demoted.** r=2.53% under new CAP=2.3% clips at relSize=1.0 (was ≈0.70 under old CAP=10%). Tightened CAP helped it. Score 27→38.

**MSTR PARTIAL framing:** overestimated r gives PARTIAL signals a known upward bias vs FULL — not "equal footing." It moved down one spot DESPITE that tailwind. Record as "competes with upward bias disclosed via badge."

**What the sign-off actually confirms:** rank stability (Δ ≤ 4 everywhere) = constants reshape scores without scrambling order. ON promotions (Low→Moderate, ~1-1.6% of chain) are the proof case: old FLOOR was burying real signal. AI #1 on $477K into $5M chain over mega-caps' scattered millions is the relSize principle working end-to-end.

**Standing watch items:** skew=1.0 across the board (dead component until opposing institutional flow appears; if constant after 5-session pool, re-examine). 5-session FLOOR/CAP re-derivation is a hard checkpoint.

## Live Distribution Summary (2026-08-13 n=33 FULL)
r p20=0.000494, p50=0.001039, p80=0.005586, p95=0.022982, max=0.103764
