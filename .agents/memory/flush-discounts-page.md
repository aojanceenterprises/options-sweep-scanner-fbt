---
name: Flush Discounts page gating
description: /flush page in discount-options — what it shows and what the user explicitly rejected
---

The `/flush` page (linked from the dashboard's VIEW FLUSH DISCOUNTS button) must show **only curated scanner setups** (SPY/QQQ rows from the regular opportunities feed, rendered with `OpportunityCard` so they click through to charts), gated by flush state.

**Why:** A first version dumped the raw Polygon SPY/QQQ call chain ($0.20–$8, 7–35 DTE) as an always-stocked board. The user explicitly rejected it ("why is there so many trades… we shouldn't have any discounts right now… these look ugly"). He wants deals to exist ONLY when the flush actually hits, matching the honest-signal philosophy of the rest of the app. The raw-chain endpoint (`flush-board`) was fully removed from the backend.

**How to apply:** When idle, the page shows a pinned "HUNTING THE DIP" status strip + "No flush, no deals." standby panel with per-index progress gauges toward the 2% flush zone (1.25% intraday trigger marker). Never reintroduce an unconditional contract list there. Note: the frontend reaches the API at root-relative `/api/...` — the artifact BASE_URL prefix does NOT route to the api-server.
