---
name: Persisted move alerts
description: DB-backed big-move alerts feed (Alerts tab) — distinct from the ephemeral toast system, detection cadence, and reason-generation approach
---

The dashboard has TWO separate alert mechanisms; do not conflate or merge them:

1. **Ephemeral toast** (`use-live-alerts.ts`, frontend-only) — fires live for whoever has a tab open, never persisted. See `live-alerts-system.md`.
2. **Persisted alerts feed** (`alerts` DB table + `/alerts` tab) — survives refreshes/new sessions, shows history.

**Why a separate mechanism instead of extending the toast hook:** the toast is inherently ephemeral/client-side and already has its own anti-flood + priority logic; bolting persistence onto it would risk regressing that system. A new, additive backend path is lower-risk.

**How it works:** detection (`lib/alerts.ts` in api-server) piggybacks on the existing 30-min scan cron tick rather than running its own poll loop or interval — avoids adding new Polygon/Gemini load beyond what already runs. Dedup is per-symbol-per-UTC-day (checked against existing rows before generating a reason), so a ticker that's up 6% all day gets one row, not one per scan cycle.

**Thresholds:** watchlist tickers use the same ≥5% threshold as the existing toast (kept in lockstep so "big" means the same thing in both places); sector ETFs use a lower ≥3% threshold since they're inherently lower-volatility baskets and the user is sector-focused.

**Reason generation:** a short Gemini + Google Search grounded one-liner per alert (same grounding pattern as the existing AI insight generator). This is best-effort — wrapped so a Gemini failure never blocks recording the alert row itself (reason column is nullable).

**How to apply:** if extending "why did X move" reasoning elsewhere, reuse the same grounded-search prompt pattern rather than inventing a new one. If adding new alert categories, extend the dedup-by-day + cron-piggyback pattern rather than adding another independent polling loop.

**Pagination:** `/alerts` uses real server-side pagination (`GET /snapback/alerts?limit&offset` → `{items, total}`, `AlertPage` schema), not a fetch-everything list — needed once the feed grows past a page or two. Only page 1 auto-refetches (60s); paging forward freezes the list so it doesn't shift under you mid-read. `SECTOR_ETFS` is duplicated in both `lib/alerts.ts` and the sector-overview route in `routes/snapback/index.ts` — keep both lists in sync when adding sectors.
