---
name: LKG price validation
description: Last-known-good underlying price integrity system — guards against stale/wrong Polygon snapshot prices corrupting OTM% and scores.
---

## Rule
Every scan cycle, `fetchUnderlyingPrices()` in `options-flow-scanner.ts` validates each fetched stock price against the last-known-good (LKG) stored in `ticker_prices`. If deviation > 15% and LKG is < 4 calendar days old, the ticker is priceSuspect. One retry fires; if still deviant, ticker is excluded from that cycle (same path as no-price). LKG only updates from accepted fetches.

## Why
MU returned ~$155 (via prevDay.c fallback) when actual spot was ~$950. The 60% OTM guard caught the absurd case, but a 20% mispriced underlying corrupts OTM%, the ITM gate, and the OTM multiplier on every contract of that ticker — silently. LKG catches this at the source.

## Architecture
- `ticker_prices` — one row per ticker, upserted each scan. Columns: symbol (unique), price, tier (lastTrade|dayClose|prevDayClose), degraded (bool), recordedAt.
- `ticker_price_suspect_events` — append-only event log. Columns: symbol, fetchedPrice, lkgPrice, deviationPct (integer %), tier, retryPrice (nullable), outcome (excluded|retry_accepted), recordedAt.
- `PriceTier = "lastTrade" | "dayClose" | "prevDayClose"` typed; `degraded = true` when prevDayClose used.
- prevDayClose always logs WARN regardless of LKG outcome (observability).

## Constants
- `LKG_WINDOW_MS = 4 * 24 * 60 * 60 * 1000` (4 calendar days)
- `PRICE_SUSPECT_DELTA = 0.15` (15%)

## First-scan behavior
On the very first scan, no LKG exists yet — deviation check is skipped, all prices accepted, LKG seeded. Validation is live from the second scan onward.

## How to apply
- Never bypass this fetch path for new underlying-price needs in the scanner.
- Reporting: `SELECT * FROM ticker_price_suspect_events ORDER BY recorded_at DESC` after 2+ sessions.
- If prevDay.c WARNs recur for the same ticker across multiple scans, consider dropping it from the fallback chain for that ticker.
