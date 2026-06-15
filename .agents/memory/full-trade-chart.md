---
name: Full-trade ticker chart
description: How the ticker-detail candlestick chart shows an entire trade (entry→now), and the anchor-alignment + session-filter rules that keep it correct.
---

# Full-trade ticker-detail chart

The ticker-detail candlestick chart shows the WHOLE trade (entry candle → now for active, → exit+~2d for closed), not a fixed recent window. Bar size scales with the span so the candle count stays readable: ≤6d=15m, ≤13d=30m, ≤45d=1h, else daily.

## Anchor must match on both sides — the critical invariant
The backend `/snapback/tickers/:symbol/candles` route and the frontend chart MUST pick the same anchor signal, or the server fetches candles around one trade while the chart marks (or fails to mark) a different one.

**Anchor rule (both sides):** active live signal, else most recent completed live signal (`source != 'backtest'`).

**Why this bit us:** the frontend used to gate the completed-signal on `ticker.signalStatus !== 'active'`. But `signalStatus` can be `'active'` from live `detectCurrentSignal` even when NO active DB row exists. In that case the frontend passed `entryTime=null` while the backend still anchored to an old completed trade → stale candles with no/incorrect entry marker.

**How to apply:** drive the chart's entryPrice/SL/TP/entryTime/signalResult from a single `chartSignal = activeSignalRecord ?? completedSignal`, where `completedSignal` is NOT gated on `signalStatus`. `effectiveEntryPrice` for an active trade equals `activeSignal.entryPrice`, so reading all chart props off `chartSignal` is both correct and simpler. If you ever change the backend anchor selection, change the frontend `chartSignal` in lockstep.

## Entry anchoring is interval-relative, not hardcoded
Because granularity varies, the chart can't assume 15m bars. It computes the median spacing between returned candles (`intervalMs`) and anchors the entry to the nearest bar within `intervalMs * 1.5`. The frontend derives this from the returned data, so any server-side downsampling stays compatible.

## Hourly session filter must keep the 9:00 ET open bucket
Polygon hourly bars are aligned to the UTC hour; the bucket containing the 9:30 open lands at 9:00 ET (minuteOfDay 540), which a strict 9:30–16:00 (570–960) filter would drop, losing the opening session bar (and possibly the entry candle). `fetchBarsRange` uses a granularity-aware lower bound: minute bars 570, hourly 540, daily unfiltered.

## Long-span safety cap
Very old still-open trades can return huge daily arrays. The route uniformly downsamples to ≤800 candles (always keeping the latest bar) so the hand-rolled SVG stays responsive; the frontend's interval-relative anchoring absorbs the wider spacing.

## Branding
Ticker-detail chart shows no data provider name. Header label is the dynamic timeframe (e.g. "1 HOUR BARS") + "DELAYED QUOTES"; the off-range badge reads "ENTRY OUTSIDE CURRENT RANGE" (the data-lag fallback is now rare since the backend fetches back to entry).
