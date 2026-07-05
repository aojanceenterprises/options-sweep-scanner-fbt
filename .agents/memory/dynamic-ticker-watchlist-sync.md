---
name: Dynamic ticker watchlist sync
description: Admin-approved/added tickers (dynamic_tickers table) must flow through every watchlist-derived read path, not just the scan cron.
---

The scan cron (`runScan` in `scanner.ts`) already correctly merged hardcoded `TICKER_CONFIGS` with DB-backed `dynamic_tickers` via `getFullWatchlist()`/`getFullTickerConfig()`. But the `/snapback/tickers` route's in-memory cache (`_refreshTickerCache` in `routes/snapback/index.ts`) independently iterated the hardcoded `WATCHLIST` constant only — so admin-added tickers showed "IN WATCHLIST" in the admin panel (which reads `dynamic_tickers` directly) but never appeared on the actual `/tickers` page.

**Why:** two parallel read paths (scanner vs. the ticker-list API cache) evolved with different watchlist sources; only one was updated when dynamic tickers were introduced.

**How to apply:** any new code path that lists/iterates "all tickers" or looks up a single ticker's config must use `getFullWatchlist()` / `getFullTickerConfig()` from `lib/tickers.ts`, never the raw `WATCHLIST` constant or sync `getTickerConfig()` — unless the symbol is provably always-hardcoded (e.g. SPY for market regime, the fixed sector-ETF list). Also apply this to any bulk `notInArray(symbol, WATCHLIST)` orphan-cleanup queries — using the hardcoded list there will delete live signal rows for legitimate dynamic tickers.
