---
name: Market Pulse / FlashPulseHeader
description: SPY+QQQ market conditions widget shown at top of Discount Options dashboard.
---

## What it is
`FlashPulseHeader` component at the top of `artifacts/discount-options/src/pages/dashboard.tsx`.
Shows "⚡ FLASH DISCOUNT READY" or "— NO FLASH DISCOUNT" based on SPY/QQQ dip status.
Includes price cards + normalized recharts AreaChart sparklines for both symbols.

## Backend
- Endpoint: `GET /api/discount-options/market-pulse`
- Route file: `artifacts/api-server/src/routes/discount-options/index.ts`
- Logic: `fetchMarketPulse()` + `fetchSymbolPulse()` in `discount-scanner.ts`
- Server-side cache: 5-minute TTL (`_pulseCacheData` / `_pulseCacheAt`)
- Returns: `{ flashReady, spy, qqq, fetchedAt }` with 60 days of daily bars

## Frontend polling
- `useMarketPulse()` hook: refetchInterval 3 min, staleTime 3 min, retry 2

**Why:** User wanted a "discount ready" indicator on login so they know when the Flash Discount window is open for SPY/QQQ. Stock setups always run; Flash plays only when SPY/QQQ are in a genuine dip (recentBigDrop=true and not within 2% of 20d high).
