---
name: Stock option premium ceiling scales with underlying
description: Why the discount scanner's stock price ceiling is max($30, 8.5% of underlying), not flat
---

The scanner's stock premium ceiling is `max(30, underlyingPrice * 0.085)`, not a flat $30.

**Why:** A flat $30 cap silently killed every swing/position (14+ DTE) setup on big-dollar stocks. AMD at ~$486 had 14–135 DTE calls 44–86% off their 90-day peaks (e.g. $500c 44 DTE, 69% off, 4,100 OI) — all rejected purely on price, leaving only short-dated bounce plays. User spotted it from the chart ("only a 4-day option?").

**How to apply:** Never tighten stock premium gates with flat dollar caps; scale by underlying. ETF/SPY/QQQ lotto ceilings are intentionally flat and separate — leave them. If a high-priced ticker shows only bounce-tier rows, suspect a price gate first, and probe by pulling the live chain + 90-day peaks directly from Polygon rather than re-reading scanner code assumptions.
