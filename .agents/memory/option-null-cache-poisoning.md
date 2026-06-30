---
name: Option historical-price null-cache poisoning
description: Why prod showed blank option ENTRY prices while dev was fine with the same Polygon key, and the durable rule to avoid it.
---

# Option historical price: never permanently cache a null

`fetchOptionContractPriceOn` (polygon.ts) memoizes per (contract, date, 30-min bucket).
A REAL historical price is immutable once the day is over, so caching it forever is correct.
A `null` (no price) is NOT safe to cache forever: it is usually a transient Polygon
throttle/timeout, especially on a long-running server.

**Symptom this caused:** the PUBLISHED app showed blank option ENTRY prices for a few
active trades (QQQ/AAPL/SPY/GDX) while the dev copy showed them fine — with the *same*
global Polygon key. The Polygon key is a Replit **secret**, and secrets are global / not
environment-scoped, so dev and prod share the identical key/plan. The divergence was NOT
the key: a transient null got cached permanently on the prod instance and was served
forever, while the dev process had cached the real value. Every spaced retry against prod
returned the same cached null, which looked like a hard failure but was just a poisoned
in-memory cache.

**Rule:** cache real (non-null) historical option prices indefinitely; cache nulls only
for a short TTL (`HIST_NULL_TTL_MS`, 10 min) so the lazy detail-lock / backfill re-attempts
and self-heals. Never let a transient null become permanent.

**Why:** a long-lived production process amplifies any "cache the failure" bug into a
permanent wrong/blank value; dev (frequently restarted, low traffic) hides it.

**How to apply:** any "immutable past value" cache that can also store a failure/empty
result must distinguish the two — success cached forever, failure cached briefly (or not
at all). Applies to other Polygon/Yahoo historical lookups too.

## Prod repair tool
`POST /api/snapback/options/relock-live` (admin-guarded: header `x-bdt-admin: $BDT_ADMIN_SECRET`)
re-pulls REAL Polygon entry (+ real exit for closed rows) for every LIVE signal, paced
~400ms/row, marks truly-missing contracts `unavailable` (never a guess), leaves backtest
rows untouched, and refuses overlapping runs (409). Add `?activeOnly=1` to fix open trades
first. Run it ONCE against the published domain after deploy (publish syncs code, not row
data — see prod-data-reconciliation.md). Genuinely-no-data contracts (e.g. niche/leveraged
ETF options like GDX/KTOS/AAPU) honestly stay `unavailable`.
