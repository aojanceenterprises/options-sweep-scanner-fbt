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

**Prices are REAL Polygon contract prices, NOT Black-Scholes.**
**Why:** BS with a guessed/inconsistent IV produced nonsense — a QQQ $720 call once showed
entry $78.97 / now $20.02 (-74.6%) on an UP stock move (a call can't lose on an up move).
Entry was BS'd with one IV (~0.85 from a bad Polygon IV) and "now" with another (~0.18).
Ben's hard rule: use real Polygon option prices (15-min delayed), never estimates.

**LIVE trades NEVER show a Black-Scholes / guessed price — if Polygon has no real price,
the UI shows "options price not available".**
**Why:** Ben's explicit rule — "i never want to see a made up price again in our dashboard."
A made-up number on a real position is worse than showing nothing.
**How to apply:** `lockRealOptionMeta` returns `optionEntryPrice: null` + `optionDataSource:
"unavailable"` (keeping the deterministic strike/expiry contract identity) when Polygon has no
real entry trade — it NEVER falls back to BS. `buildStandardOptionViewLive` only treats entry
as real when `optionDataSource === "polygon"`, derives "now" solely from a real snapshot /
locked exit, and emits `dataSource: "unavailable"` (null prices) when nothing real exists.
`dataSource` enum is `"polygon" | "black-scholes" | "unavailable"`. The backfill script
UPDATES (not skips) live rows with no real price so legacy BS estimates are cleared to
"unavailable"; it always writes `optionExitPrice` (real or null) on closed rows to clear stale
values. Frontend `ticker-detail.tsx` shows a "PRICE N/A" badge + "OPTION PRICE NOT AVAILABLE"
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
- BS (`buildStandardOptionView` / `deriveStandardOptionMeta`) is used ONLY for `source=
  'backtest'` sims (thousands of historical rows, labeled "EST. MODEL"). It is NEVER used for
  a LIVE row — illiquid live names (e.g. SLV) show "unavailable", not a BS guess.
- **Performance:** `/signals` list keeps BS for `source='backtest'` sims (thousands of rows)
  and only does real per-row fetches for LIVE rows (few). Active live = cached snapshot;
  closed live = stored `optionExitPrice` (no fetch). Never real-price every backtest row.
  **Route consistency:** all three live endpoints (detail, list, hot) return an explicit
  "unavailable" optionSignal for ACTIVE live rows with a contract but no real price (the active
  snapshot fetch happens regardless, so no added cost). Closed live rows with no real price are
  OMITTED (`optionSignal: null`) rather than re-fetched on every list load — a perf guard.
- Identical-views constraint still holds: entry/exit are stored (identical everywhere); only
  the live "now" of active trades varies, which is inherently a live quantity.

**Drift-prevention rule for rows missing metadata** (legacy rows, or fire-time persist
failed): derive the contract DETERMINISTICALLY from the signal's OWN entry via
`deriveStandardOptionMeta` — strike = ATM at the entry price, expiry = monthly expiry
anchored to the entry DATE, entry = BS at entry. **Never** anchor strike/expiry to the
request-time price/date.
**Why:** an architect review caught that the original lazy-backfill used the current
price + today, which would permanently persist the WRONG contract for an old signal first
viewed days later (or after a monthly-expiry roll).
**How to apply:** all three producers — scanner fire-time, the detail-route lazy path,
and the one-off backfill script — converge on `deriveStandardOptionMeta`, so every locked
contract matches regardless of which path wrote it.

**Completeness rule:** a row counts as "locked" only when strike, expiry, AND entry price
are all present. For BACKTEST rows, a partial row (strike/expiry but null entry) falls through
to BS derivation so the entry is computed + persisted. For LIVE rows, a partial row is the
INTENTIONAL "unavailable" state (Polygon had no real price) — it must NOT be BS-filled; render
it as "price not available". `hasStoredOption` (entry != null) therefore gates BS-derivation
for backtest, NOT live-row rendering — live active rows render via contract identity
(strike+expiry) so the unavailable state surfaces instead of disappearing.

**BDT BLITZ is unrelated:** it is a separate short-dated weekly aggressive play with its
own contract — do not unify it with the Standard monthly call.

**Prod note:** publishing syncs schema but NOT row data, so after deploy the prod rows
need the contract backfilled (run the backfill script against prod, or rely on the
detail-route lazy path for active signals). See `prod-data-reconciliation.md`.
