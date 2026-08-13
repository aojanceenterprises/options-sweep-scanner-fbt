---
name: ET trading date
description: Always use getEtDate() for any Polygon API call that needs today's trading date — never raw UTC date.
---

# ET Trading Date Rule

## The Rule
Any code that computes "today's trading date" for Polygon API calls MUST use
`getEtDate()` from `artifacts/api-server/src/lib/et-date.ts`.

Never use `new Date().toISOString().slice(0, 10)` for this purpose.

## Why
The server runs UTC. US options market is Eastern Time (ET = UTC-4 EDT / UTC-5 EST).
At 11 PM ET (3 AM UTC next day), the UTC date string has rolled to "tomorrow."

Polygon returns NOT_AUTHORIZED for a date with no US market activity (the future UTC date).
This looks like a plan limitation but is actually a timezone bug.

## How to Apply
- `getEtDate()`: returns current ET date as YYYY-MM-DD (UTC-4 approximation, correct for EDT;
  1hr off in EST but only between 7-8 PM ET, irrelevant to trading hours)
- `getEtDateMinus(n)`: returns ET date minus n calendar days
- The cache key for `_tradesCache` uses `todayISO` — must be ET date or cache never hits across
  the midnight UTC boundary while ET is still the same trading day.

## Confirmed via A1 Diagnosis (Aug 2026)
- ET date "2026-08-12" at 3 AM UTC Aug 13 → Polygon status: DELAYED, prints returned ✓
- UTC date "2026-08-13" at 3 AM UTC Aug 13 → Polygon status: NOT_AUTHORIZED ✗
- Developer plan DOES give 15-min delayed access to today's full completed session.
