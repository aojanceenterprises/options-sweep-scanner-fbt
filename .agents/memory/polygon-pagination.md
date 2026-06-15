---
name: Polygon 30m range pagination
description: Why fetch30mBarsRange must paginate + when it fails loud vs degrades silently
---

# Polygon 30m ranged fetch

Polygon caps each 30-minute aggregates response at ~2088 bars (~3 months) regardless of the `limit` param. A multi-month/year range MUST follow `next_url` to page through, or you silently get only the first ~3 months. This was a latent seeder bug.

## strict vs graceful mode

`fetch30mBarsRange(symbol, from, to, { strict })`:
- **strict: true** — bulk-historical callers (the optimizer script, the `/backtest/run` DB seeder) THROW on any pagination interruption (page failure after retries, non-OK status, MAX_PAGES cap reached with pages still pending, or zero bars). Never seed/optimize on a truncated range.
- **strict: false (default)** — live callers (interactive `/backtest/simulate`, the exit scanner) degrade gracefully and return whatever pages succeeded (or `[]`).

**Why:** silent truncation in the bulk path recreates the original "only 3 months backtested" bug while looking successful. Live UI paths should not hard-error on a transient page failure.

**How to apply:** any NEW bulk/historical fetch (seeding, optimization, analytics) must pass `{ strict: true }`. Leave it off only for interactive/live single-shot fetches.

## Live "recent N bars" fetchers had the SAME truncation bug

`fetch30mBars` / `fetch15mBars` (the live recency fetchers powering sector-overview, watchlist, ticker detail, and signal detection) used a single-page `polygonGet` with `limit=5000` and `.slice(-limit)`. Polygon paginates 30m/15m aggregates at a LOW page size when `limit` is small (~167 raw bars per page) and returns ONLY the first (oldest) ascending page with `next_url` set. So `.slice(-limit)` served bars that were ~7 trading days stale — e.g. QQQ read "DEEP DIP rsi 25" while it was actually near its highs (+3% on the day).

**Fix:** `fetch30mBars` now delegates to `fetch30mBarsRange` (follows `next_url`); `fetch15mBars` bumped to `limit=50000`. Empirically `limit=50000` returns a full ~16-day recent window in ONE page (no `next_url`), so request volume across 45 tickers stays ~1 call each.

**Why:** a small `limit` does NOT mean "give me fewer bars from one page" — Polygon paginates and you silently get the OLDEST page. Never trust a single small-`limit` aggregates page for recency.

**How to apply:** any aggregates fetch (even "just the latest N bars") must either follow `next_url` or use `limit=50000`. A small `limit` + `.slice(-limit)` is a stale-data trap. Conditional residual risk: ascending paginated live fetch can still skew stale if a later page fails mid-stream (strict=false) — use `sort=desc` if freshest-first guarantees ever become critical.
