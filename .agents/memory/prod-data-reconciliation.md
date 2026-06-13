---
name: Production data reconciliation
description: Why the published B.D.T app can show stale trades after a dev rebuild, and the correct way to refresh production signal data.
---

# Production data reconciliation

Publishing syncs **code and DB schema** to production — it does NOT copy development
**row data**. The dev and prod databases are separate. So rebuilding the track record
in dev (`rebuild-track-record.ts` against `DATABASE_URL`) leaves the published app
showing whatever was last seeded into the prod DB, which can be an older book entirely
(removed tickers still present, new tickers missing).

**Symptom:** user says "I still see the old trades" on the live app after a dev-side
ticker/strategy change.

**Why scripts can't fix it:** the agent cannot run write scripts against prod, and
`executeSql(environment:"production")` is read-only. Production data can only be changed
by the production app itself at runtime.

**The fix:** the app exposes `POST /api/snapback/backtest/run` which reconciles the
signals table in whatever environment it runs in. On `force:true` it:
- prunes backtest rows for symbols not in the seedable set (removed/forward-only),
- prunes live rows for symbols no longer on the watchlist at all (keeps real live
  history for current tickers, including forward-only names like SPCX which stay listed),
- re-seeds backtest data for every seedable ticker (skips `NO_SEED_TICKERS` so SPCX is
  never fabricated).

It is guarded by the `BDT_ADMIN_SECRET` shared env var (header `x-bdt-admin`); fails
closed if unset. Procedure to refresh prod: **(1) publish so prod has current code +
the secret, then (2) POST force:true to the published domain with the header.** Verify
with read-only prod SQL grouped by `source` + `symbol` (removed tickers gone, AMZU/new
present, SPCX backtest count = 0, SPCX live preserved).
