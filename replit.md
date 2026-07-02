# BDT Dashboard

A professional trading signal dashboard that runs the Snapback strategy on 30-minute bars across a watchlist of 45+ tickers, powered by Polygon live data and Gemini AI insights.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/snapback run dev` — run the dashboard frontend (port 21275)
- `pnpm --filter @workspace/freeaccess run dev` — run the "Big Dipper LIVE" webinar funnel (port 21284, served at `/freeaccess`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `POLYGON_API_KEY`, `GEMINI_API_KEY`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Frontend: React + Vite + Tailwind + Recharts + Framer Motion

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth)
- `lib/db/src/schema/signals.ts` — Signals table schema
- `artifacts/api-server/src/lib/tickers.ts` — Ticker watchlist + per-ticker config (RSI, TP, SL)
- `artifacts/api-server/src/lib/strategy.ts` — RSI calculation + signal detection logic
- `artifacts/api-server/src/lib/polygon.ts` — Polygon API client (30m bars) + real option contract pricing
- `artifacts/api-server/src/lib/options.ts` — Option contract locking/exit-pricing helpers
- `artifacts/api-server/src/lib/gemini.ts` — Gemini AI insight generation
- `artifacts/api-server/src/lib/scanner.ts` — Scan cron, exit-fill logic, Telegram alert gating
- `artifacts/api-server/src/routes/snapback/index.ts` — All Snapback API routes
- `artifacts/api-server/src/lib/alerts.ts` — Big-move alert detection (watchlist + sector ETFs)
- `artifacts/snapback/src/` — React frontend (dashboard, watchlist, ticker detail, signals, alerts)
- `artifacts/freeaccess/src/` — "Big Dipper LIVE" webinar funnel frontend
- `artifacts/bdt-webinar/` — 192-slide sales deck artifact (see `.agents/memory/webinar-beats-project.md`)

## Architecture decisions

- Strategy is server-side: RSI (Wilder's smoothing) on Polygon 30-min bars. Signal = RSI ≤ oversoldLevel AND close > previous candle's high, one-at-a-time trade management. Per-ticker configs match the original Pine Script parameters.
- Tier system (1-5: Coiled/Snap/Lock/Elite/Apex) derives from win rate on completed signals; requires ≥5 completed trades to move above Coiled.
- Polygon data is fetched on-demand (no polling); "Force Scan" triggers new signal detection + DB persistence, and never duplicates active signals for the same ticker.
- API endpoints with both path AND query params cause Orval TS2308 type collisions — remove query params from path-param endpoints (defaults live on the backend).
- Option pricing: the "Standard" call is locked at signal fire time and is the single source of truth. Prices are always REAL (Polygon first, Yahoo Finance live-chain fallback for active trades), NEVER Black-Scholes/estimated. Full rules, helper functions, and history in `.agents/memory/option-contract-locking.md` — read before touching any option-pricing code.

## Product

- **Dashboard** (`/`): overall win rate, active signals count, hot setups, top movers
- **Watchlist** (`/tickers`): all 45+ tickers with tier badge, RSI, price, win rate, signal status
- **Ticker Detail** (`/tickers/:symbol`): candlestick+RSI charts, entry/SL/TP overlays, AI insight, signal history
- **Signals** (`/signals`): filterable signal log (all/active/won/lost/pending)
- **Alerts** (`/alerts`): persistent, paginated feed of big-move alerts (watchlist ≥5%, sector ETFs ≥3%) with a Gemini "why it moved" reason, plus new-setup ("entry") and take-profit-win ("win") events — losses are intentionally never persisted here, mirroring the Telegram close-alert preference below. Piggybacks on the existing 30-min scan cron (no separate polling), dedupes per symbol per UTC day, best-effort (never blocks signal scanning). Separate from the pre-existing ephemeral toast (`use-live-alerts.ts`). See `.agents/memory/persisted-move-alerts.md`.
- **Big Dipper LIVE** (`artifacts/freeaccess`, served at `/freeaccess`): an evergreen webinar funnel — Vimeo video, simulated live chat, a Gemini moderator "Micheal", and a timestamp-driven cue engine (`src/lib/cue-schedule.ts`) that is the single source of all chat (no random ambient chatter). The access link drops at a scripted cue and is hard-guardrailed pre-drop (see User preferences below); post-drop the link carries forward any UTM/`aff` params the visitor arrived with, for ClickFunnels attribution. Full behavior, knowledge base, and persona roster in `.agents/memory/webinar-funnel-guardrail.md`.

## User preferences

- **Never show raw RSI numbers or the word "RSI" anywhere in the UI.** Rebranded as "the Dip" fuel-gauge meter (NO DIP → DEEP DIP). Internal `rsi` identifiers are fine. See `artifacts/snapback/src/components/dip-meter.tsx`.
- Keep the "Little Dipper" (VIP) / "Big Dipper" signal concept.
- **NEVER show a made-up/estimated option price.** Real Polygon price → Yahoo live-chain fallback (active trades only) → "not available". Black-Scholes is removed entirely. Only re-price current LIVE/new trades, never backfill old/backtest signals. See `.agents/memory/option-contract-locking.md`.
- **Webinar funnel access link is a hard guardrail:** `https://www.findbettertrades.com/big` must NEVER appear in the UI before the scripted `dropLink` cue fires (enforced at model, backend, and frontend layers). See `.agents/memory/webinar-funnel-guardrail.md`.
- **Webinar chat must avoid classic AI/bot tells:** sparse emojis, never em dashes/semicolons, evergreen greetings (no hardcoded "Morning").
- **Telegram alerts: send ONLY the setup/entry alert — no SL/TP "trade closed" alerts.** Trades still close internally; pings are silenced. See `.agents/memory/telegram-alert-freshness.md`.
- **Setup alerts fire ONLY for setups triggering the current trading day (ET)** — prior-day carryovers are tracked but not re-announced as "just fired" (the ORCL/ARM bug). See `.agents/memory/telegram-alert-freshness.md`.

## Gotchas

- After any OpenAPI spec change, re-run codegen: `pnpm --filter @workspace/api-spec run codegen`
- After DB schema changes: `pnpm --filter @workspace/db run push`, then `pnpm run typecheck:libs`
- Polygon free tier may rate-limit bulk ticker scans — `triggerScan` uses `Promise.allSettled` for partial-failure resilience
- **Gap-aware exit fills**: live exits book the real bar OPEN on a gap through TP/SL, not the capped level. See `.agents/memory/gap-aware-exit-fill.md`.
- **Phantom stops**: never judge a same-day entry's SL/TP hit from the whole-day `dayHigh`/`dayLow` (includes pre-entry action). See `.agents/memory/phantom-stop-safety-net.md`.
- **Publishing syncs code + DB schema, NOT row data.** To refresh prod signal rows after deploy, use the guarded admin endpoints — see `.agents/memory/prod-data-reconciliation.md`.
- **Locked option contracts live in row data, so they don't publish either** — active signals self-heal on first ticker-detail view; use `backfill-options.ts` to lock all rows. See `.agents/memory/option-contract-locking.md`.

## Optimization workflow

After any `tickers.ts` or `strategy.ts` change:

```bash
# 1. Fetch any missing bars (skips already-cached tickers)
MODE=fetch pnpm --filter @workspace/api-server exec tsx src/scripts/optimize.ts

# 2. Run grid optimizer → writes .local/state/bdt-optimized.json
MODE=opt pnpm --filter @workspace/api-server exec tsx src/scripts/optimize.ts

# 3. Apply results to tickers.ts manually, then re-seed DB
pnpm --filter @workspace/api-server exec tsx src/scripts/seed-from-cache.ts
```

Bar cache lives at `.local/state/bdt-bars/<SYMBOL>.json` (24mo, ~6400 bars per ticker). Set `REFETCH=1` to force re-fetch all.

The current book is **win-rate-first** (`reoptimize.ts` VARIANT=E): among configs clearing profitability floors (PF ≥ 1.4, expectancy ≥ 0.8%), pick highest win rate, tight volatility-scaled stops capped at −12% (1x) / −15% (leveraged). Every ticker in `tickers.ts` backtests at ≥70% WR. SPCX is forward-only (`NO_SEED_TICKERS`), never backtest-seeded. Full rationale in `.agents/memory/backtest-honesty.md`.

Honest backtest: intrabar TP/SL collisions resolve **stop-first** (never optimistically books the win). Dashboard `overallWinRate` uses backtest data until live completed trades reach 200.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See `.agents/memory/MEMORY.md` for the full index of durable decisions and gotchas — the notes above are summaries; the linked topic files have the full detail and history
