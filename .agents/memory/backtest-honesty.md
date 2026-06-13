---
name: Backtest honesty rules
description: Two correctness rules that keep B.D.T win rates honest — intrabar TP/SL resolution and forward-only no-seed tickers.
---

# Backtest honesty rules

## Intrabar TP/SL collision must resolve stop-first
When a single OHLC candle's range touches BOTH the take-profit and the stop-loss,
the backtest must count it as a **loss** (stop assumed hit first). OHLC gives no
intrabar sequence, so never give the trade the benefit of the doubt.

**Why:** The original engine booked a win whenever `high >= TP` regardless of whether
`low <= SL` in the same bar. Combined with wide (18%) stops this manufactured a ~94%
"win rate" mirage — one big loss silently erased ~7 small winners. The user's whole
ask was an honest high-WR book, so optimistic resolution is unacceptable.

**How to apply:** In `strategy.ts runBacktest`, compute `hitSL = low <= SL` first, then
`hitTP = !hitSL && high >= TP`. Note: on 30m bars with tight stops + small targets,
collisions are extremely rare in practice — fixing it changed the optimized book by
zero tickers — but the rule must stay correct for volatile/leveraged names.

## Forward-only tickers: never seed, never erase
Tickers with no trustworthy price history (e.g. SPCX — SpaceX is private; its cached
bars are of dubious provenance) must show on the watchlist but accumulate a track
record from **live signals only**. Listed in `NO_SEED_TICKERS` in `tickers.ts`.

**Why:** User had prior "fake data" drama and is adamant: never fabricate data. A
backtest over untrustworthy bars is fabrication.

**How to apply:** `rebuild-track-record.ts` skips no-seed symbols in the backtest loop,
AND deletes with `notInArray(symbol, noSeed)` so previously accumulated real live rows
survive a rebuild instead of being wiped by the full-table delete.
