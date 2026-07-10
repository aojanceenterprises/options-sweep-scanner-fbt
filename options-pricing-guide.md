# How to Get Real Option Prices (Polygon Options API)

A spec for the content machine. The golden rule: **only ever use a REAL traded price.
Never estimate, never use a formula (Black-Scholes), never guess. If you can't find a
real price, output "not available" — a made-up price is worse than no price.**

> Note: the data source is **Polygon** (polygon.io), a market-data API.
> It is NOT "Polymarket" (a prediction/betting market — unrelated, do not use it).

---

## 1. Which contract to look at

Before you can price anything, you must identify the exact contract. An option is
defined by four things:

- **Underlying symbol** — e.g. `QQQ`, `AAPL`
- **Type** — `call` or `put`
- **Strike price** — e.g. `720`
- **Expiration date** — e.g. `2026-07-17`

If any one of these is wrong, every price lookup will fail with "contract not found."

### Picking the strike (the #1 thing it's probably getting wrong)

Do **not** just round the stock price to the nearest $5 or $10 and assume that strike
exists. Real strike ladders skip levels, especially on high-priced stocks. A strike
that isn't actually listed will 404 forever.

**Always confirm the strike against the real listed ladder first:**

```
GET /v3/reference/options/contracts
    ?underlying_ticker=QQQ
    &expiration_date=2026-07-17
    &contract_type=call
    &limit=1000
```

This returns every real contract for that symbol + expiry. Snap your target strike to
the **closest one that actually appears in this list** before doing anything else.

### Picking the expiry

Pick a real listed expiration (monthly expiries — 3rd Friday — are the most liquid).
The contracts reference call above will show you which expiries exist.

---

## 2. Build the contract ticker (OCC format)

Polygon identifies a contract with an OCC-format string:

```
O: + SYMBOL + YYMMDD + C/P + (strike × 1000, padded to 8 digits)
```

Example: QQQ, 2026-07-17, call, strike 720 →

```
O:QQQ260717C00720000
```

Breakdown:
- `O:` prefix
- `QQQ` symbol (uppercase)
- `260717` = expiry as YYMMDD
- `C` = call (`P` for put)
- `00720000` = 720 × 1000 = 720000, left-padded to 8 digits

One wrong character = 404. Build it programmatically, never by hand.

---

## 3. Get the price

### Current / live price (for an active or brand-new position)

Single-contract snapshot:

```
GET /v3/snapshot/options/{underlying}/{optionContractTicker}
```

Use the `day.close` field for the current price. (Prices are ~15 minutes delayed on
standard plans — that's fine, it's still a real traded price.)

### Historical price (the price at a specific past moment)

Use the aggregates (bars) endpoint for that option contract to get the traded price at
the exact entry/exit time. For a 30-minute bar:

```
GET /v2/aggs/ticker/{optionContractTicker}/range/30/minute/{from}/{to}
```

Take the bar that covers the moment you care about. This is how you lock in a real
entry price or exit price after the fact.

> Polygon only keeps roughly the last ~23 months of option history. Older than that
> returns NOT_AUTHORIZED — those simply can't be real-priced, so they're "not available."

---

## 4. Fallback order (do them in this exact order)

1. **Polygon** — the real source for both live snapshots and historical bars.
2. **Yahoo Finance** — a live fallback ONLY for a currently-active trade or a
   brand-new signal. Yahoo only exposes the *current* option chain (no history), so it
   can price "right now" but can NEVER price a past entry/exit moment.
3. **Neither returned a real price → output "not available."** Do not fall back to any
   formula or estimate.

---

## 5. Checklist for the content machine

- [ ] Am I querying Polygon (polygon.io), not "Polymarket"?
- [ ] Did I confirm the strike exists in `/v3/reference/options/contracts`?
- [ ] Did I build the OCC ticker correctly (`O:...`, strike × 1000, 8-digit pad)?
- [ ] Live price → `/v3/snapshot/options/{underlying}/{ticker}` → `day.close`
- [ ] Historical price → `/v2/aggs/ticker/{ticker}/range/30/minute/{from}/{to}`
- [ ] No real price found? → "not available." Never a made-up number.
