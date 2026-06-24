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
- Every surface renders the stored contract through ONE pure helper,
  `buildStandardOptionView`. It recomputes ONLY the "now" price (BS from the stored iv +
  the live/exit stock price); strike/expiry/entry never change. It makes NO Polygon call,
  so it is safe to run per-row on list/hot endpoints.
- "now" is anchored by an `asOf` arg: current time for active trades, the row's exit time
  for closed trades, so a closed row freezes its exit valuation (no post-close theta).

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
are all present. A partial row (strike/expiry but null entry) must fall through to
derivation so the entry is computed + persisted, never rendered null.

**BDT BLITZ is unrelated:** it is a separate short-dated weekly aggressive play with its
own contract — do not unify it with the Standard monthly call.

**Prod note:** publishing syncs schema but NOT row data, so after deploy the prod rows
need the contract backfilled (run the backfill script against prod, or rely on the
detail-route lazy path for active signals). See `prod-data-reconciliation.md`.
