---
name: T+1 reconciliation fix — direct Polygon OI lookup
description: Reconciliation no longer piggybacks scan flows; fetches OI per-contract directly from Polygon.
---

# T+1 Reconciliation Fix

## Rule
`storeAndReconcileOrders` must NEVER use `scan.flows` (or any spike-gated list) as the OI source for reconciliation. Contracts with no unusual activity TODAY (the normal signature of a held open position) would silently miss and receive a sentinel CHURNED verdict via the null path.

## How it works now
1. Fetch awaiting orders grouped by underlying symbol.
2. One `fetchContractOI(symbol, tickers[])` call per symbol — uses `ticker.any_of` chain snapshot, with individual-contract fallback for expired/delisted.
3. `tPlus1Source = 'measured'` for every reconciled row; `'unmeasurable'` if Polygon has no record.
4. `tPlus1OiDelta = NULL` for unmeasurable (never 0-sentinel again).

## Delta=0 is now always real
Old code wrote `tPlus1OiDelta = 0` for both "genuinely unchanged OI" and "contract not in scan" (two cases, one value). Now: measured zero is stored as 0; unmeasurable is stored as NULL with status='unmeasurable'. Ambiguity eliminated.

**Why:** 306 of 439 churned Aug-13 orders took the old null path, making their verdict unmeasured. CRM260814P00210000 (expired that day, prior=0, actual next-day OI=101, threshold=50) was incorrectly churned — confirmed flipped to OPENED after fix.

## Confirmed impact (Aug 13 re-run)
- 17 verdicts flipped churned → opened
- 0 unmeasurable (all 540 measured)
- 0 sentinel zeros remaining

## Files
- `artifacts/api-server/src/routes/discount-options/index.ts` — `storeAndReconcileOrders` (removed allFlows param)
- `artifacts/api-server/src/lib/polygon.ts` — `fetchContractOI` exported function
- `lib/db/src/schema/flowOrders.ts` — `tPlus1Source` column added
- DB: `ALTER TABLE flow_orders ADD COLUMN t_plus1_source text`

## Re-run endpoint
`POST /api/discount-options/reconciliation/rerun` — resets prior-date awaiting orders and re-reconciles with fresh Polygon OI. Returns before/after comparison.
