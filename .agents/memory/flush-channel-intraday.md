---
name: Flush channel intraday pulse
description: How the Flush Discount Hunter's intraday trigger, chart, and headlines work — canonical window rules and Polygon quirks.
---

# Flush Discount Hunter — intraday channel

- Two-tier signal: `recentBigDrop` (daily, 2% zone) = CONFIRMED flush; `intradayFlush` (≥1.25% below rolling intraday high) = trigger-happy early signal. UI shows "⚡ TRIGGER FIRED" / "Flush trigger fired." for the early state, "IN FLUSH" only when confirmed.
- **Canonical window rule:** server `pctBelowIntradayHigh` and the frontend chart MUST use the same rolling high — trailing ~39 30-min bars (~3 sessions) *including the live price point*. If they drift apart the header disagrees with the chart.
- **Why:** first implementation used whole-10-day max server-side vs 39-bar rolling client-side; review caught materially different trigger states.
- Polygon 30m aggs paginate aggressively (sometimes 1 day / 17 bars per page even with limit=5000) — must follow `next_url`. Live snapshot price can exceed delayed bars; clamp dip at 0.
- Chart timestamps rendered in America/New_York regardless of viewer TZ.
- Headlines = Polygon gainers/losers snapshot, filtered: ticker ≤4 letters (kills warrants), |chg|<30%, price ≥$5, day vol ≥500k.
- Pulse cache (5 min) has in-flight coalescing to avoid concurrent Polygon fan-out.

**Trigger must unlock deals (Aug 2026):** the SPY/QQQ scan gate and flash-tier classification accept the intraday trigger (`intradayFlush`) as sufficient — not just the confirmed close-based `recentBigDrop`. If the UI shows "TRIGGER FIRED", the scanner must be able to produce flash setups, or the flush page promises deals it can never deliver (user hit exactly this). The ≥20% intraday option-crush requirement still does the real filtering.
