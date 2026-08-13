---
name: Bi-directional ATM-anchored option scan
description: How the option chain scanner covers wide-chain tickers (SPY/QQQ/NVDA) without missing ATM region.
---

# Bi-Directional ATM-Anchored Scan (Session B)

## The Rule
`scanOneTicker` must always use a bi-directional split anchored at `underlyingPrice`,
NOT a single ASC-from-lowest-strike pass. The old unidirectional scan silently
truncated wide chains (SPY ~2000 strikes) at the low end, never reaching ATM.

## Why
Old scan: `sort=strike_price&order=asc`, 3 pages × 250 = 750 contracts total.
For SPY at $775, the 750 lowest-strike contracts are all deep OTM puts / deep ITM
calls — the ATM region ($760–$790) was never fetched.

Bi-directional fix:
- "above" pass: `strike_price.gte=${atm}&order=asc` → OTM calls, ITM puts above spot
- "below" pass: `strike_price.lte=${atm}&order=desc` → OTM puts, ITM calls below spot
Both sides run in parallel, merged and deduplicated on `contractTicker`.
Max: 3 pages × 2 sides × 250 = 1500 contracts per ticker.

## Acceptance Test Results (Aug 2026)
- SPY: 1500 scanned, hitPageLimit=BOTH, ATM=775.39, near-ATM strikes [760-780] ✓
- QQQ: 1500 scanned, hitPageLimit=BOTH, ATM=725.94 (no qualifying flow today, but chain covered) ✓
- TLT: 1186 scanned, hitPageLimit=NO, ATM=82.57, near-ATM strikes [80, 82.5] ✓
- NVDA: 1480 scanned, hitPageLimit=BELOW only, ATM=226.01, near-ATM strikes [220-247] ✓

## Implementation Details
- `fetchUnderlyingPrices(symbols)` — one Polygon v2/snapshot batch call (not per-ticker)
- `fetchDirectionPages(symbol, date, maxDate, anchor, direction)` — one scan side
- `resultToEntry(r, symbol, today, scanNow, chainTruncated)` — shared parse/filter
- `FlowEntry.chainTruncated` — propagated from coverage to each contract
- `FlowSignal.chainTruncated` — rolled up: true if ANY dominant contract is truncated
- `FlowScanResult.perTickerCoverage` — Record<ticker, TickerCoverage>
- Signals response includes `coverage` key — use for v2 chainOpenValue integrity checks

## Fallback Behavior
If stock price fetch fails for a ticker, `underlyingPrice=0` triggers a
single-direction fallback (ASC, 6 pages = same contract count as bi-dir).
`hitPageLimitAbove` is set; `hitPageLimitBelow=false`.

## Why chainTruncated matters for v2
v2 relSize = `signalInstPremium / chainOpenValue`. If the chain is truncated,
`chainOpenValue` is incomplete (missing the full ITM + far-OTM regions) and
relSize is overstated. Signals with `chainTruncated=true` must use PARTIAL
scoring in v2 — suppress relSize or substitute a floor constant.
