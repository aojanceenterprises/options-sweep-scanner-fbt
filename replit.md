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
- `artifacts/api-server/src/lib/polygon.ts` — Polygon API client (30m bars)
- `artifacts/api-server/src/lib/gemini.ts` — Gemini AI insight generation
- `artifacts/api-server/src/routes/snapback/index.ts` — All Snapback API routes
- `artifacts/snapback/src/` — React frontend

## Architecture decisions

- Strategy is implemented server-side: RSI (Wilder's smoothing) computed on Polygon 30-min bars. Signal = RSI ≤ oversoldLevel AND close > previous candle's high, with one-at-a-time trade management.
- Tier system (1-5: Coiled/Snap/Lock/Elite/Apex) is derived from win rate on completed signals stored in DB. Tiers require ≥5 completed trades to move above Coiled.
- Polygon data is fetched on-demand per request (no polling). The "Force Scan" button is the trigger for new signal detection and DB persistence.
- Per-ticker configs (RSI period, oversold level, TP%, SL%) match the original Pine Script parameters exactly.
- API endpoints with both path AND query params cause Orval TS2308 type collisions — fix by removing query params from path-param endpoints (put defaults on backend).
- The "Standard" option call is locked at signal fire time (persisted in the `option*` columns on the signals table) and is the single source of truth. **Option prices are REAL Polygon contract prices (15-min delayed), NOT Black-Scholes** — BS with guessed IV produced nonsense (a QQQ call once showed -74.6% on an UP stock move). Entry is locked to the real 30-min option bar at the entry moment; closed trades lock the real exit price into `optionExitPrice`; active trades show the real live single-contract snapshot. Helpers live in `polygon.ts` (`buildOptionContractTicker`, `fetchOptionContractNow`, `fetchOptionContractPriceOn`) and `options.ts` (`lockRealOptionMeta`, `fetchRealOptionExitPrice`, `buildStandardOptionViewLive`). **LIVE trades NEVER fall back to Black-Scholes** — if Polygon has no real price for the contract, the row is marked `optionDataSource:'unavailable'` (null prices) and the UI shows "OPTION PRICE NOT AVAILABLE" / a "PRICE N/A" badge. **Black-Scholes has been REMOVED ENTIRELY** — there is no estimated option price anywhere, for LIVE or backtest rows (Ben: "never do your fall back again, those prices are never even close"). Both `source='backtest'` sims AND live rows are now REAL-priced from Polygon historical aggregates (entry + exit) via `lockRealOptionMeta`/`fetchRealOptionExitPrice`. Closed rows are served by the pure `buildLockedOptionView` (real stored entry/exit, realized gain); active live rows by `buildStandardOptionViewLive` (real live snapshot). `buildStandardOptionView`/`deriveStandardOptionMeta`/`blackScholesCall` are DELETED; `deriveStandardOptionMeta` is now identity-only (no guessing). The effective `dataSource` is `polygon|yahoo|unavailable` (the OpenAPI/Zod enum still lists `black-scholes` for back-compat but nothing emits it). **Yahoo Finance is a REAL live fallback for LIVE/active trades: when Polygon has no real price, the live render (`buildStandardOptionViewLive`) and the fire-time entry lock (`lockRealOptionMeta`) try Yahoo's CURRENT option chain (`lib/yahoo.ts`, `fetchYahooOptionNow`) before falling to `unavailable`.** Yahoo only has the CURRENT chain (no history), so it can price an ACTIVE trade's "now" and a BRAND-NEW signal's entry (now ≈ entry), but NEVER a historical entry/exit. The Yahoo ENTRY is gated TWO ways: the caller must opt in (`allowYahooEntry`, only the fire-time scanner does) AND the fire moment must be fresh (≤90 min) — so a later lazy detail-view lock can never persist Yahoo's current price as a stale, wrong cost basis. Yahoo v7 needs a cookie+crumb (cookie from `fc.yahoo.com` to avoid header overflow; crumb from `query2/v1/test/getcrumb`), cached + refreshed on 401. **Old/backtest signals are intentionally LEFT ALONE — do NOT re-price or backfill them** (Ben: focus only on current live + new trades). They show no card / `unavailable` since BS was removed, which is fine. Polygon's plan only serves option aggregates within ~its historical window (~23 months), and Yahoo has no history, so old contracts stay `unavailable`, NOT estimated. Detail, list, and hot endpoints surface the explicit "unavailable" state for ACTIVE live rows (closed live rows with no real price are omitted, a perf guard). `backfill-options.ts` exists but should NOT be run against backtest per the current direction. Strike/expiry/entry/exit are stored (identical across card + detail); only the live "now" of active trades varies. BDT BLITZ is a separate short-dated weekly play with its own contract. See `.agents/memory/option-contract-locking.md`.

## Product

- **Dashboard** (`/`): overall win rate, active signals count, hot setups, top movers
- **Watchlist** (`/tickers`): all 45+ tickers with tier badge, RSI, price, win rate, signal status
- **Ticker Detail** (`/tickers/:symbol`): candlestick+RSI charts, entry/SL/TP overlays, AI insight, signal history
- **Signals** (`/signals`): filterable signal log (all/active/won/lost/pending)
- **Big Dipper LIVE** (`artifacts/freeaccess`, served at `/freeaccess`): an evergreen webinar funnel — Vimeo video with a "CLICK TO START" gate, a simulated "live" chat (real attendees enter a name only), a Gemini moderator "Micheal" (display name; internal identifiers keep `michael`; backend `POST /api/webinar/chat`) who answers from a built-in knowledge base in `buildSystemPrompt` (strategy/Snapback, "the Dip" gauge, dashboard scans 70+ tickers, live+backtest proof, Big vs Little Dipper, one-signal-three-ways/BDT BLITZ, start with a single share, and the offer: 30 days free / normally $997/yr / one-time 2-year option / not auto-renew) plus a COMMON QUESTIONS objection-handling block — instructed to give real substance (not deflect), never guarantee returns, and NEVER say "RSI" (it's "the Dip"), all while the existing no-link guardrail holds. Micheal's personality is "cranked up": chill/fun/short (usually one line), and he NEVER uses em dashes or semicolons (the classic chatbot tell) — the prompt forbids them AND `deBotify()` strips them from his output as a hard guarantee. He is also ROOM-AWARE: the frontend sends `roomContext` (the last ~6 room lines, "Author: text") so he reacts to what's actually being said, but that field is UNTRUSTED client input, so `sanitizeRoomContext()` drops any URL/domain line + bounds size before it touches the prompt (the model stays link-blind even via context). There's a timestamp-driven cue engine (`src/lib/cue-schedule.ts`) that is now the SINGLE source of all chat. There is NO random ambient chatter — every line is scripted in `CUE_SCHEDULE` and tied to a real transcript moment, so the room only reacts when something is actually being said (quiet stretches are intentional). The one extra source of room lines is `buildUserReactions()` (`cue-schedule.ts`): when the REAL attendee posts a message, 1–3 personas react to it (agree / empathize / pile onto a question) based on the message's detected vibe (skeptic/question/excited/greeting/generic), staggered with jitter — so the room feels like it's listening to the user, not just running the script. These reactions come from curated, LINK-FREE pools (NEVER model-generated), so the link guardrail is untouched; reacting to a real user message is consistent with "the room only reacts when something is actually being said". Cue types: `chat` (one persona line), `qa` (one or more attendees ask → Michael "types" then answers, via `setIsMichaelTyping`), `affirmation` waves (kind-driven: fired/ready/yes/in/twoYear, fired only at real "type X in chat" prompts), `hypeWave` (a post-drop burst of enthusiastic FREE-offer reactions — "CANNOT believe this is free", "VIP deal is a no-brainer"; gated on `dropLinkFired` + always scheduled after the 1913s drop, NO URL), `showWinner` (real recent winners via `useListSignals({status:'won'})`), a one-time `dropLink`, and recurring `linkReminder` re-posts. A roster of ~10 recurring personas (Marcus the skeptic, Diane, Ty, Priya, Greg, Sandra, Hassan, Kev, Megan, Renee) each have a consistent voice — documented at the top of `cue-schedule.ts`; Marcus has a deliberate skeptic→convinced arc. Cues are synced to the real transcript timestamps (`attached_assets/auto_generated_captions...`); the host drops the link at **31:53** ("go to www.findbettertrades.com/big") — verified against the transcript, NOT 28:22 (the old value fired the CTA ~3.5 min early). Michael posts a clickable in-chat CTA + the URL at the drop and re-posts it through the back half (button also shows below the video). `linkReminder` cues MUST always be scheduled after `dropLink`. The drop is a big moment: a branded `OfferRecap` card (`components/offer-recap.tsx`, mirrors the closing slide's price/value stack from `artifacts/bdt-webinar` — kept in `src/lib/offer.ts`) renders below the video, Michael "spams" the link with a couple extra messages, and a **pinned access bar** sticks to the top of the chat (`webinar-chat.tsx`) — all gated by `linkDropped`. Chat lines render as a clean two-line layout (bold colored name over the message, NO colon). The moderator Michael (every `mod`-kind message) renders with his REAL photo (`@assets/image_1782492142094.png`, hard-wired in `chat-message.tsx`) and an "FBT Support" badge — he is the room's FBT Support/moderator (same guy as the support photo). Other personas can opt into a real photo via `avatarUrl` on `ChatMessageData`. The chat seeds a RANDOMIZED handful of "waiting room" greetings on load via `buildPreRoll()` (a pool of greeting-only lines + a random Micheal welcome — different every visit, never a link/claim) so it's never an empty black box and doesn't read the same to repeat visitors. The name-entry prompt (`webinar-chat.tsx`) is deliberately prominent — an amber, glowing, autofocused input under a bouncing "👋 Enter your name to join the live chat" header with an amber Join button — so attendees clearly know to enter a name before they can chat. Mobile: `vimeo-player.tsx` uses `playsinline` + unmutes inside the tap gesture, with a muted-autoplay fallback that surfaces a one-tap "Tap for sound" button (iOS-safe). Micheal may also share ONE contact, `support@findbettertrades.com`, for follow-up — it's the only thing `stripLinks()` lets through, and only when it stands alone (any appended path/query/subdomain trips the URL stripper and replaces the whole reply). A ClickFunnels/Chatwoot "MessageHub" support widget (`src/lib/support-widget.ts`) loads HIDDEN and is revealed RIGHT AFTER the drop via the `revealSupport` cue, framed as conversion/help (Micheal points people to the chat bubble to get them signed up, with follow-up reminder cues); it carries NO access URL and no longer auto-opens (must never cover the offer). After the drop there is also an `AccessModal` (`components/access-modal.tsx`) — a big closeable branded popup with the URL + CTA — fired by desktop exit-intent and by an end-of-talk `accessPopup` cue (~51:10); it renders only behind `{accessModal && linkDropped}`. The `OfferRecap` carries an honest scarcity line ("free access could close when this session ends — we can't promise it'll stay open"). The `showWinner` line rotates among several phrasings (no options/calls figure — it could round to a broken "+-0%"). There is intentionally no in-room email field / chat DB — email is captured at the dropped link. See `.agents/memory/webinar-funnel-guardrail.md`.

## User preferences

- **Never show raw RSI numbers or the word "RSI" anywhere in the UI.** The indicator is rebranded as "the Dip" and shown only as a fuel-gauge / fear-greed style meter with descriptive zones (NO DIP → DEEP DIP). Internal code/variable names may keep `rsi`. See `artifacts/snapback/src/components/dip-meter.tsx`.
- Keep the "Little Dipper" (VIP) / "Big Dipper" signal concept.
- **NEVER show a made-up/estimated option price.** Option prices must be REAL: Polygon first (15-min delayed), then a **Yahoo Finance live-chain fallback** for LIVE/active trades, and only if BOTH fail show "options price not available." Never a Black-Scholes (or any) guess. (Ben: "i never want to see a made up price again in our dashboard." / "never do your fall back again, those prices are never even close." / "make sure all our options prices ARE legit from polygon. if that doesnt work try yahoo finance as a fall back if that price doesnt show then just do the not available.") **Black-Scholes is removed ENTIRELY — no "EST. MODEL" estimate anywhere.** **Focus ONLY on current LIVE trades + new trades — do NOT go back and re-price/backfill old/backtest signals.** Yahoo has only the CURRENT chain (no history), so it can't price historical rows; old contracts stay `unavailable`, not estimated. See `.agents/memory/option-contract-locking.md`.
- **Webinar funnel (`/freeaccess`) access link is a HARD guardrail: the URL `https://www.findbettertrades.com/big` must NEVER appear in the UI before the host's scripted "dropLink" cue fires.** Three layers enforce this: (1) the Gemini moderator is never given the link and is told to refuse to share it; (2) the backend `stripLinks()` removes any URL the model emits; (3) the frontend only renders the CTA/anchor when `linkDropped === true` (set solely by the `dropLink` cue). The link is a client constant (in the JS bundle) — that is acceptable; it must not be *displayed* pre-drop. See `.agents/memory/webinar-funnel-guardrail.md`.
- **Webinar chat must avoid the classic AI/bot tells — Ben dislikes them.** Keep emojis sparse (the moderator "Micheal" uses them very rarely; scripted persona lines are emoji-light by design) and NEVER use em dashes/semicolons in chat copy. Greetings must be evergreen — never hardcode "Morning" (viewers watch at any hour/timezone); use `timeGreeting()` in `cue-schedule.ts` or time-neutral wording. The lone intentional UI emoji is the 👋 name-entry header in `webinar-chat.tsx`.
- **Telegram alerts: send ONLY the setup/entry alert — NO Stop-Loss or Take-Profit "trade closed" alerts.** Trades still close internally (dashboard track record stays honest); the close pings are silenced. Gated by `SEND_TRADE_CLOSE_ALERTS` in `scanner.ts` (set env `BDT_SEND_CLOSE_ALERTS=1` to re-enable).
- **Setup alerts fire ONLY for setups that trigger the current trading day (ET).** A setup carried over from a prior session is still tracked on the dashboard but must NOT be re-announced as "just fired" at the next open (this was the ORCL/ARM next-morning bug). Gated by `freshSignalSince` in `scanner.ts` (env `BDT_ALERT_PRIOR_DAY=1` restores prior-day alerts). The `/signals/hot` feed + dashboard `hotSetups` share the same helper.

## Gotchas

- After any OpenAPI spec change, re-run codegen: `pnpm --filter @workspace/api-spec run codegen`
- After DB schema changes: `pnpm --filter @workspace/db run push`, then `pnpm run typecheck:libs`
- Polygon free tier may rate-limit bulk ticker scans — `triggerScan` uses `Promise.allSettled` to handle partial failures gracefully
- The "Force Scan" only adds NEW signals; it won't duplicate active ones for the same ticker
- **Phantom stops: live SL/TP detection must never judge a hit from the whole-day `dayHigh`/`dayLow` for a SAME-DAY entry** — the day range includes pre-entry price action and books a stop the instant a mid-session trade opens (this booked SPCX lost -8% when its real post-entry low was $150.72 vs a $148.29 stop). The intraday safety net uses the current live price for same-day entries; full-day range only for prior-day entries. `reconcileLiveSignals` (completed-bars-only, stop-first) repairs already-booked phantom rows — run it after deploy to clean prod. See `.agents/memory/phantom-stop-safety-net.md`.
- **Publishing syncs code + DB schema to production, NOT row data.** A dev-side track-record rebuild does NOT update the published app — prod keeps its own (often older) signal data. To refresh production: publish first, then `POST /api/snapback/backtest/run` with body `{"force":true}` and header `x-bdt-admin: $BDT_ADMIN_SECRET` against the published domain. `force:true` prunes orphan backtest+live rows for removed/forward-only symbols, skips `NO_SEED_TICKERS` (never fabricates SPCX), and re-seeds the current book. The endpoint is guarded by `BDT_ADMIN_SECRET` (shared env var). See `.agents/memory/prod-data-reconciliation.md`.
- **The locked option contract lives in row data, so it does NOT publish either.** After deploy, prod's existing signal rows have empty `option*` columns until populated. Active signals self-heal on first ticker-detail view (the detail route lazy-locks real prices via `lockRealOptionMeta`), but to lock contracts on ALL rows (incl. closed/list/backtest) run `backfill-options.ts [backtest|live]` against prod. The backtest pass is idempotent (skips rows already `optionDataSource='polygon'`) and entry-anchored, so it never drifts; expect a chunk of old backtest rows to land `unavailable` (Polygon historical-option window). See `.agents/memory/option-contract-locking.md`.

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

The current book is **win-rate-first** (see `reoptimize.ts` VARIANT=E): among configs that clear real profitability floors (profit factor ≥ 1.4, expectancy ≥ 0.8%), pick the highest win rate, using tight volatility-scaled stops capped at −12% (1x) / −15% (leveraged). Every ticker in `tickers.ts` backtests at ≥70% WR; names that couldn't clear that bar honestly were removed. SPCX is forward-only (`NO_SEED_TICKERS`) — never backtest-seeded.

The legacy `optimize.ts` grid scored by `WR² × log(trades) × PF`; that produced wide-stop "mirage" win rates and is kept only as reference.

Honest backtest: when a single candle touches both TP and SL, `runBacktest` resolves **stop-first** (counts a loss) — never optimistically books the win.

Dashboard `overallWinRate` uses backtest data (~2539 signals, ~82% WR) until live completed trades reach 200.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
