---
name: Track-record rebuild & tier thresholds
description: Rules for rebuilding the signal track record from current config, and the coupled min-trade thresholds that decide per-ticker tiers.
---

# Track-record rebuild (live + backtest from current config)

To make EVERY trade reflect the current optimized config, rebuild from the real cached bars + real `runBacktest()`, partitioned by `entryTime`:
- `entryTime >= cutoff` (recent window) → `source='live'` (won/lost)
- `entryTime < cutoff` → `source='backtest'` (won/lost)
- the still-open (pending) trade → `source='live'`, `status='active'`

**Why:** the ticker-detail route MERGES live + backtest history. If the two sources overlap in time, the same trade shows twice. Partitioning by `entryTime` guarantees each trade lands in exactly one source → continuous, non-overlapping history.

**How to apply:** see `artifacts/api-server/src/scripts/rebuild-track-record.ts`. Iterate `WATCHLIST` only (deleting all signals + reseeding from watchlist auto-drops orphaned tickers and synthetic seeds). Do delete+insert in one `db.transaction`. Active signal id is deterministic (`SYMBOL_entryTimeMs`); scanner dedups by `(symbol, entryTime)` and blocks on existing active per symbol, so no collision. Older seeded actives that later hit TP/SL correctly close as `live` even past the cutoff — that's intended.

# Per-ticker tier threshold must match calculateTier's minimum

`calculateTier` returns Coiled (tier 1) when `totalTrades < 5`. `buildTickerStatus` (routes/snapback/index.ts) must only PREFER the live sample for tier/WR when `liveTrades >= 5`, otherwise fall back to backtest.

**Why:** if the live-preference threshold is lower (e.g. `>= 3`) than calculateTier's gate (5), tickers with 3–4 live completed trades use the thin live sample and collapse to Coiled even at 100% WR — a dead-zone. A short live window (e.g. 30-day rebuild) gives ~3–4 completed/ticker and triggers this.

**How to apply:** keep the two thresholds in lockstep. Other `>= 3` checks in the dashboard (hot-setup `tier >= 3`, breadth `total >= 3`) are unrelated — don't touch them.
