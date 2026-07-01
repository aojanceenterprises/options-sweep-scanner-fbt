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

**DO NOT re-price or backfill old/backtest signals — focus only on current LIVE + new trades.**
**Why:** Ben's explicit scope correction: "why would you need to go back and do all our old
trades focus on the current LIVE trades and any new trades." Old backtest rows simply show no
card / `unavailable` (BS is gone), which is acceptable. A backfill of backtest rows was
started and then KILLED per this direction. `backfill-options.ts` still exists but should NOT
be run against backtest. Polygon caps option history at ~23mo (403 `NOT_AUTHORIZED` older), and
Yahoo has NO history, so old contracts can't be real-priced anyway.

**Yahoo Finance IS a REAL live fallback for LIVE/active trades (Polygon → Yahoo → unavailable).**
**Why:** Ben reversed the earlier "no Yahoo" stance: "make sure all our options prices ARE legit
from polygon. if that doesnt work try yahoo finance as a fall back if that price doesnt show then
just do the not available." Yahoo exposes only the CURRENT option chain (no history), so it can
price an ACTIVE trade's live "now" and a BRAND-NEW signal's entry (now ≈ entry) — but NEVER a
historical entry/exit (that would invent a wrong number).
**How to apply:** `lib/yahoo.ts` `fetchYahooOptionNow(symbol, expiryISO, strike, type)` — Yahoo v7
needs a cookie+crumb: cookie from `fc.yahoo.com` (the full quote HTML page overflows undici's
header limit, so DON'T use it), crumb from `query2/v1/test/getcrumb`; cached 30min, refreshed on
401. Null chain results cached only ~8s (transient-failure guard). `buildStandardOptionViewLive`
tries Yahoo for an active trade's "now" when Polygon's snapshot is empty. `lockRealOptionMeta`
tries Yahoo for the ENTRY only when the caller opts in (`allowYahooEntry`, true ONLY in the
fire-time scanner) AND the fire moment is ≤90 min old — so a later lazy detail-view lock can
never persist Yahoo's current price as a stale, wrong cost basis. `dataSource` can be `"yahoo"`;
the frontend treats `polygon|yahoo` as real (badge "LIVE DATA" / "LIVE · YF").

**LIVE trades NEVER show a Black-Scholes / guessed price — if Polygon has no real price,
the UI shows "options price not available".**
**Why:** Ben's explicit rule — "i never want to see a made up price again in our dashboard."
A made-up number on a real position is worse than showing nothing.
**How to apply:** `lockRealOptionMeta` returns `optionEntryPrice: null` + `optionDataSource:
"unavailable"` (keeping the deterministic strike/expiry contract identity) when Polygon has no
real entry trade — it NEVER falls back to BS. `buildStandardOptionViewLive` only treats entry
as real when `optionDataSource === "polygon"`, derives "now" solely from a real snapshot /
locked exit, and emits `dataSource: "unavailable"` (null prices) when nothing real exists.
The effective `dataSource` is `"polygon" | "yahoo" | "unavailable"` (the OpenAPI/Zod enum still
lists `"black-scholes"` for back-compat but nothing emits it — left in to avoid codegen churn). The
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

**Auto-retry for missing entry price (no longer depends on a page view):** the entry-anchored
option bar (30m bar STARTING at entryTime) structurally can't exist until that bar closes,
plus Polygon's own feed delay on top — so a fire-time lock can legitimately come back
`unavailable` even though a real price prints minutes later. Previously the ONLY way to
re-check was someone opening that ticker's detail page (lazy lock in the route) — a signal
could sit stuck on "unavailable" indefinitely if nobody looked (this is what delayed CAT's
$1000 call). `updateActiveSignals` (`scanner.ts`) now retries `lockRealOptionMeta` for any
active signal with a contract but no real entry price, every 30-min scan cycle, capped to
signals that entered within the last 4h.
**Why the 4h cap:** a genuine "hasn't printed yet" gap resolves quickly; some contracts
(non-standard/unlisted strikes) 404 forever, and without a cap that's a wasted Polygon call
every 30 min for the entire life of the trade, for nothing.
**Never mention "Polygon"/"Yahoo" by name in user-facing copy** — those are internal source
labels; the UI should just say the price isn't available.

**Strike selection must snap to a REAL listed strike, not a naive $-rounding.**
**Why:** `calcATMStrike` rounds to a $-increment (e.g. nearest $10 above $500), but Polygon's
actual listed strike ladder for a given expiry is NOT always that uniform, especially for
high-priced names (CAT's ladder skips some $10 levels near $1000). A fabricated strike that
isn't actually listed 404s "Options contract not found" on EVERY attempt — this is a permanent
failure, not the transient kind the null-cache/4h-retry logic was built for, so a contract like
this stayed stuck on "unavailable" indefinitely even after retries/relocks (recurred on CAT
again after the earlier 4h-retry fix, because that fix only helps transient gaps).
**How to apply:** `lockRealOptionMeta` now calls `findNearestListedStrike` (polygon.ts,
`/v3/reference/options/contracts?underlying_ticker=...&expiration_date=...&contract_type=call`)
to snap the rounded strike to the closest one Polygon actually lists for that symbol+expiry
before ever building a ticker/fetching a price. The real ladder for an already-listed expiry
is fixed, so a successful lookup is cached indefinitely per (symbol, expiry, type); a failed
lookup is not cached (transient API hiccups get retried). Applies automatically to every
caller of `lockRealOptionMeta` (fire-time scanner, lazy detail-view lock, `relock-live` admin
repair) since they all route through it.

**Every DB write after a re-lock must persist the FULL contract, not just the price.**
**Why:** the scanner's 4h retry-lock (for signals whose entry price wasn't available yet)
only wrote `optionEntryPrice`/`optionContract`/`optionDataSource`, not `optionStrike`/
`optionExpiry`. After the listed-strike fix above started correcting a wrong strike
in-memory, that retry path fetched the RIGHT price (for the corrected strike) but left
the OLD wrong strike sitting in the DB — a real, self-inconsistent row (right price, wrong
strike number) that's worse than either being fully wrong or fully right.
**How to apply:** any write of `lockRealOptionMeta`'s result must include `optionStrike` +
`optionExpiry` alongside price/contract/dataSource — never a partial field subset. The
`relock-live` admin route already did this correctly; the scanner's inline retry did not.

**Spread-quality warnings (classifySpread in options.ts):** ONLY label a contract
`wide`/`extreme` when REAL bid/ask proves it. The no-quote fallback must NEVER return
wide/extreme — it defaulted to `wide` on thin OI/volume, and since Polygon Starter rarely
sends live bid/ask, that over-flagged perfectly tradable contracts (Ben: "sometimes they
weren't even that bad"). Fallback rewards clear liquidity (`tight`) else stays neutral
(`normal`). Bands loosened to <12 tight / <30 normal / <50 wide / else extreme.
**Why:** false WIDE-SPREAD banners + "prefer stock" nudges scared members off good trades.
