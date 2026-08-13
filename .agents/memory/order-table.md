---
name: Order Table
description: Architecture and design decisions for the reconstructed institutional order view — one row per burst or spread structure.
---

## Rule
The scanner surface (FlowScanner page, "/") is replaced by the Orders table. The underlying scan endpoint (`/discount-options/orders`) survives as internal supply.

## Why
Product decision: traders need order units, not raw contract-day rows. One burst = one order. One spread structure = one order.

## Qualification gates
- **Burst row**: ≥ 1 non-cancel, non-stock-option-combo print ≥ $100K notional in the burst (MIN_ORDER_NOTIONAL = 100,000).
- **Structure row**: netPremium ≥ $100K. Gross premium alone does not qualify.
- DTE window: 1–30 days (shares enrichment cache with signals endpoint).

## Row unit
- `kind = "burst"` | `"structure"`
- `orderKey` = `${contractTicker}:${burstStartMs}` for bursts; `spread:${contractTicker}:${burstStartMs}` for structures.
- `orderDollars` = net premium for structures; burst VWAP × size × 100 for bursts.
- Spread legs suppress individual burst rows. One structure row for the whole leg pair (long-leg contract info shown).

## T+1 confirmation
- All new rows insert as `tPlus1Status = "awaiting"`.
- `storeAndReconcileOrders()` runs on each `/orders` call: reconciles prior-day awaiting rows vs current scan OI.
  - OI delta ≥ 50% of orderSize → `"opened"` ✓
  - Not in today's scan OR delta < threshold → `"churned"`.
- DB insert uses `onConflictDoNothing` (orderKey unique) — safe to call every scan.

## Data-integrity guard (MU adjusted-strike problem)
- `resultToEntry()` in `options-flow-scanner.ts` returns null + warns when:
  1. `|otmPct| > 60%` — catches adjusted/non-standard strikes far from spot.
  2. Non-standard OCC suffix (rest after `O:{SYMBOL}` must match `^\d{6}[CP]\d{8}$`).

## No directional language
Orders page never uses "bought", "bullish", "bearish", "net new". Info tooltip on C/P column explains put volume ≠ put buying.

## How to apply
- New orders features: build onto `/discount-options/orders` endpoint + `orders.tsx`.
- Do NOT touch: scoring, signals route/page, front page, universe list.
- Correction 2 (ITM put leg convention) still open: current code uses debit-spread convention (higher-strike put = long). User has not decided whether to switch to ATM-proximity.
