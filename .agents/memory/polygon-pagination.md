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
