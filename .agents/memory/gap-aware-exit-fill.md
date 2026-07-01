---
name: Gap-aware exit fill (live stock exits)
description: Live signal exits fill at the real gap open, not the capped TP/SL level; reconcile re-prices already-closed rows on drift.
---

# Gap-aware exit fill

Live (non-backtest) signal exits book at the REAL achievable fill, not the TP/SL level:

- **Gap-up win**: if the triggering bar OPENS above the take-profit, fill at that open (a win bigger than the target %).
- **Gap-down loss**: if the bar OPENS below the stop-loss, fill at that open (a loss worse than the stop %).
- **No gap** (level crossed intrabar): fill at the exact TP/SL level, as before.

One helper `gapAwareExitPrice(status, takeProfit, stopLoss, fillRef)` centralizes this and is applied in all exit paths (completed-bar close, intraday live safety net using the live price, and `reconcileLiveSignals` using the bar open).

`reconcileLiveSignals` also re-prices rows whose OUTCOME is unchanged but whose stored `exit_price` is stale/capped (drift > 0.005), updating `exit_price`/`exit_time`/`pnl_percent`. Without this, an already-"won" capped row never gets corrected.

**Why:** a genuine gap-up was being capped at the target. META entered 563.92, target 581.97, but Jul 1 2026 gapped OPEN to 607.91 — the honest realized stock gain is +7.8%, not the capped +3.2%. The option leg was already real (+71.2%); only the stock leg was wrong.

**How to apply:**
- This is the STOCK exit price only. It does NOT touch option pricing (options stay real Polygon/Yahoo, never estimated).
- Backtest rows are untouched — reconcile filters `ne(source, "backtest")`.
- The change is surgical: only genuine gaps drift; intrabar hits still equal the level, so most rows never move.
- To apply in prod after a publish: `POST /api/snapback/live/reconcile` with header `x-bdt-admin: $BDT_ADMIN_SECRET` against the published domain (row data does not publish). Then relock options as usual.
- Expect historical live stock gains to move from capped TP/SL to honest gap fills after a prod reconcile — inspect the returned `details`/`changed` count.
