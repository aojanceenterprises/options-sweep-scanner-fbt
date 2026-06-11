---
name: Backtest seeding workflow
description: How to re-seed the DB with optimized backtest data after tickers.ts changes
---

## Rule
After any tickers.ts or strategy.ts change, re-seed using the LOCAL cache workflow (not the API route):

1. `MODE=fetch pnpm --filter @workspace/api-server exec tsx src/scripts/optimize.ts` — fetch missing bars (adds to `.local/state/bdt-bars/`)
2. `MODE=opt  pnpm --filter @workspace/api-server exec tsx src/scripts/optimize.ts` — grid search, writes `.local/state/bdt-optimized.json`
3. Apply results to `artifacts/api-server/src/lib/tickers.ts`
4. `pnpm --filter @workspace/api-server exec tsx src/scripts/seed-from-cache.ts` — wipes old backtest rows, inserts fresh ones with correct `signalType`

Do NOT use `POST /api/snapback/backtest/run` — it refetches from Polygon (slow, rate-limited) and does not run the optimizer.

**Why:** The API-backed `/backtest/run` was the original approach but it ignores per-ticker optimized configs and can't use the cached bars. The tsx scripts are faster and consistent with optimizer output.

**How to apply:** Run after any tickers.ts change or after adding new tickers to the watchlist.

## Dashboard WR fallback
Dashboard `overallWinRate` uses backtest data when live completed trades < 200. This threshold was set because old live signals were from un-tuned configs and would pollute the dashboard WR figure.

## SPXL caution
SPXL optimizer result (tp=15, sl=20, 11 trades) was clearly overfit — too few trades. Manual config used instead. Always sanity-check tickers with <15 optimized trades.

## NASA thin history
NASA ETF launched March 2026 (~3 months). Only 7 trades produced. Tier shows Apex (100% WR) but interpret with caution — MIN_TRADES=5 for thin-history tickers.
