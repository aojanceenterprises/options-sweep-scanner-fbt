---
name: Polygon v3/snapshot/options quirks
description: Hard limits and undocumented behaviors of the Polygon v3/snapshot/options/{symbol} endpoint.
---

## Rules

- **limit max = 250** — sending limit > 250 returns HTTP 400 ("Failed to parse query parameters") for some tickers. Always use limit=250.

- **valid sort fields**: only `strike_price` and `expiration_date` are accepted. `sort=open_interest`, `sort=day.volume`, or any other field returns `{"status":"ERROR","error":"Invalid value for sort parameter."}` — the response has HTTP 200 but empty results and no exception is raised. This silently zeroes out all contract counts.

- **day.volume after hours**: Polygon DOES retain today's session volume after market close in `day.volume`. Contracts that didn't trade return `day.volume: null` (not 0), so `?? 0` is required.

- **OI can be 0**: same-day or expiring contracts often have `open_interest: 0`. These are "new position" openers — real signal. Cap spike at 999 rather than dividing by zero or filtering them out.

- **Pagination**: use `next_url` to page through contracts. The next_url already contains the apiKey param — do not append it again. Cap at 3 pages per ticker to avoid hanging the batch scan.

**Why:** These gotchas cause silent zero-result scans that are extremely hard to debug — no exception is thrown, just empty arrays. Learned the hard way during the flow scanner build.

**How to apply:** Every new Polygon options snapshot call must use `limit=250`, one of the two valid sort fields, handle `day.volume ?? 0`, and handle `open_interest === 0` without a divide-by-zero.
