---
name: Option contract locking (single source of truth)
description: Why/how the Standard call contract is locked at fire time and served identically everywhere; the entry-anchored derivation rule that prevents drift.
---

# Standard option contract = single source of truth

The "Standard" call shown on a signal must be IDENTICAL on the signals-list card and
the ticker-detail panel, and must NOT change on reload from one day to the next.

**The bug this prevents:** the same signal once showed a different expiry/price on the
card vs the detail panel, and entry prices drifted, because each surface recomputed
strike/expiry/time-to-expiry from "today" (the frontend had its own duplicate
Black-Scholes; the detail route rebuilt the contract from the current price/date every
load).

**The rule:**
- The contract (strike, expiry, iv, entry option price, liquidity) is LOCKED at signal
  fire time and persisted on the signal row.
- Every surface renders the stored contract; strike/expiry/entry never change.
- "now" is anchored by an `asOf` arg: current time for active trades, the row's exit time
  for closed trades, so a closed row freezes its exit valuation.

**Prices are REAL Polygon contract prices, NOT Black-Scholes. Black-Scholes is now REMOVED
ENTIRELY — for LIVE *and* backtest rows. There is no estimated option price anywhere.**
**Why:** BS with a guessed/inconsistent IV produced nonsense — a QQQ $720 call once showed
entry $78.97 / now $20.02 (-74.6%) on an UP stock move (a call can't lose on an up move).
Entry was BS'd with one IV (~0.85 from a bad Polygon IV) and "now" with another (~0.18).
Ben's hard rule: use real Polygon option prices (15-min delayed), never estimates — escalated
to "never do your fall back again, those prices are never even close." So `blackScholesCall`,
`buildStandardOptionView`, and the BS branch of `deriveStandardOptionMeta` were DELETED.
Closed rows (live AND backtest) are served by the pure `buildLockedOptionView` (real stored
entry/exit + realized gain, `unavailable` if no real price); active live rows by
`buildStandardOptionViewLive`. `deriveStandardOptionMeta` is now identity-only (no guessing).

**Backtest rows are real-priced too — but Polygon's plan caps option history at ~23 months.**
**Why:** historical option aggregates 403 `NOT_AUTHORIZED` ("plan doesn't include this data
timeframe") for dates older than ~23mo. So `backfill-options.ts backtest` real-prices what it
can (~65% of the 24-mo book) and marks the rest `unavailable` (null prices, card hidden) —
never estimated. The backtest WIN RATE is share-based and unaffected; only the per-signal
option card goes dark on old rows.
**Yahoo was considered and REJECTED:** Yahoo Finance exposes only the CURRENT option chain, no
historical option prices, so it cannot backfill old backtest contracts. Adding it would solve
nothing for the backtest and just add a second data source to reconcile.

**LIVE trades NEVER show a Black-Scholes / guessed price — if Polygon has no real price,
the UI shows "options price not available".**
**Why:** Ben's explicit rule — "i never want to see a made up price again in our dashboard."
A made-up number on a real position is worse than showing nothing.
**How to apply:** `lockRealOptionMeta` returns `optionEntryPrice: null` + `optionDataSource:
"unavailable"` (keeping the deterministic strike/expiry contract identity) when Polygon has no
real entry trade — it NEVER falls back to BS. `buildStandardOptionViewLive` only treats entry
as real when `optionDataSource === "polygon"`, derives "now" solely from a real snapshot /
locked exit, and emits `dataSource: "unavailable"` (null prices) when nothing real exists.
The effective `dataSource` is `"polygon" | "unavailable"` (the OpenAPI/Zod enum still lists
`"black-scholes"` for back-compat but nothing emits it — left in to avoid codegen churn). The
backfill script UPDATES (not skips) live rows with no real price so legacy BS estimates are
cleared to "unavailable"; it always writes `optionExitPrice` (real or null) on closed rows to
clear stale values. The backtest pass is idempotent (skips rows already `optionDataSource=
'polygon'`) and runs through a bounded concurrency pool (~6) for the Polygon rate limit; 403s on
old contracts are caught inside `fetchOptionContractPriceOn` (returns null → `unavailable`),
so they never crash the run. Frontend `ticker-detail.tsx` shows a "PRICE N/A" badge + "OPTION PRICE NOT AVAILABLE"
box and renders null entry/now as "N/A".
**How to apply:**
- `polygon.ts`: `buildOptionContractTicker` (OCC `O:`+SYM+YYMMDD+C/P+strike*1000 padded to 8),
  `fetchOptionContractNow` (live single-contract snapshot `day.close`, 60s cache),
  `fetchOptionContractPriceOn` (historical 30-min option bar at entry/exit moment, cached
  forever — immutable). Polygon Options Starter supports BOTH per-contract snapshot and aggs.
- Entry is locked to the real 30-min bar price at the entry moment (`lockRealOptionMeta`);
  closed rows lock the real exit price into the new `optionExitPrice` column
  (`fetchRealOptionExitPrice`). Active "now" = real live snapshot via
  `buildStandardOptionViewLive`. AT-TP projection uses the real snapshot delta when present.
- There is NO Black-Scholes path anymore. Backtest rows are pre-priced ONCE by the offline
  backfill (real Polygon entry/exit or `unavailable`) and then served from stored columns via
  `buildLockedOptionView` — the request path never computes or estimates an option price.
- **Performance:** `/signals` list serves backtest rows from stored columns (no per-row fetch)
  and only does a live snapshot fetch for ACTIVE live rows (few). Active live = cached snapshot;
  closed live = stored `optionExitPrice` (no fetch). Never real-price every backtest row at
  request time — that's what the offline backfill is for.
  **Route consistency:** all three live endpoints (detail, list, hot) return an explicit
  "unavailable" optionSignal for ACTIVE live rows with a contract but no real price (the active
  snapshot fetch happens regardless, so no added cost). Closed live rows with no real price are
  OMITTED (`optionSignal: null`) rather than re-fetched on every list load — a perf guard.
- Identical-views constraint still holds: entry/exit are stored (identical everywhere); only
  the live "now" of active trades varies, which is inherently a live quantity.

**Drift-prevention rule for rows missing metadata** (legacy rows, or fire-time persist
failed): lock the contract DETERMINISTICALLY from the signal's OWN entry via
`lockRealOptionMeta` — strike = ATM at the entry price, expiry = monthly expiry anchored to
the entry DATE, entry = the REAL Polygon 30-min option bar at the entry moment (null →
`unavailable`, never estimated). **Never** anchor strike/expiry to the request-time price/date.
**Why:** an architect review caught that the original lazy-backfill used the current
price + today, which would permanently persist the WRONG contract for an old signal first
viewed days later (or after a monthly-expiry roll).
**How to apply:** all producers — scanner fire-time, the detail-route lazy path, and the
backfill script — converge on `lockRealOptionMeta`, so every locked contract matches
regardless of which path wrote it. (`deriveStandardOptionMeta` survives only as an identity
helper returning the stored values; it no longer guesses.)

**Completeness rule:** a row counts as "locked" only when strike + expiry are present. The
entry PRICE is real-or-null: a row with a valid contract but null entry is the INTENTIONAL
"unavailable" state (Polygon had no real price) for BOTH live and backtest — it must NOT be
filled with an estimate; render it as "price not available" / hide the card. Rows render via
contract identity (strike+expiry) so the unavailable state surfaces instead of disappearing.

**BDT BLITZ is unrelated:** it is a separate short-dated weekly aggressive play with its
own contract — do not unify it with the Standard monthly call.

**Prod note:** publishing syncs schema but NOT row data, so after deploy the prod rows
need the contract backfilled (run the backfill script against prod, or rely on the
detail-route lazy path for active signals). See `prod-data-reconciliation.md`.
