---
name: Dashboard win-rate vs backtest win-rate
description: Why the dashboard headline win rate differs from the ~88% optimized backtest
---

# Two separate signal populations

Signals are stored with a `source` column. Two populations coexist:
- `source = 'backtest'` — the optimizer/seeder output (currently ~2405 signals, ~88% win rate, 49 tickers). Feeds the **tier system** and the dashboard **top-ticker fallback**.
- everything else (live auto-scan) — feeds the dashboard **headline** `overallWinRate` / `totalTrades` (the route filters `ne(source, 'backtest')`).

**Consequence:** the dashboard headline can read much lower than the 88% backtest (e.g. ~46% over ~73 live trades) because it intentionally shows only live auto-scan performance, accumulated under whatever configs were live at the time. This is by design, NOT a seeding bug. Per-ticker tier badges and the top-ticker list still reflect the high backtest win rates.

**Why this matters:** a future agent debugging "why is the win rate low after I re-seeded?" should check the `source` filter before assuming the seed failed. Verify the seed with a direct `WHERE source='backtest'` query, not the dashboard headline.
