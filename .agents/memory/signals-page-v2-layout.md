---
name: Signals page v2 layout
description: Two-section signals page design — hero top-5 + browse with filter chips; key constants and rules.
---

## Two-Section Layout

**Hero "Today's Best Signals"**: top 5 by `convictionScore`, hard cap at 5, never padded.
- "Met the bar" gate: `convictionScore >= 1` (score=0 means relSize=0 → r below FLOOR → no measurable institutional flow).
- `TOP_SCORE_FLOOR = 1`, `TOP_CAP = 5` constants at top of signals.tsx.
- If < 5 qualify: "Only N met the bar today" inline next to the heading.
- Card component: `TopSignalCard`. Shows rank + score block (label + number), direction, expiry+DTE, sweep count, dominant premium, inst line (blockVolumeDollars + blockPct), vs opposing, since-time. PARTIAL badge visible on card when `scoreBasis === 'PARTIAL'`.

**Browse section**: all signals, sortable via filter chips.
- Chips replace the old 5 tab-cards: Top Scored | Newest | Biggest | Most Active | Most Aggressive | My List.
- Row component: `SignalRow` (same dense grid as before).

## Sub-$50K Contract Collapse

`SUB_FLOOR = 50_000`. Contracts below this threshold are hidden in drill-downs behind a toggle ("▼ show N sub-$50K contracts"). Displayed at reduced opacity (60%) when revealed. Applies to both `TopSignalCard` and `SignalRow` via shared `ContractDrillDown` component.

**Why:** sub-$50K legs are noise in institutional flow context; collapsing keeps the dominant contracts immediately legible.

## Bug Fixed on Ship

`logger` reference in fire-and-forget r-distribution log (signals handler) escaped the handler scope → `ReferenceError` crash on first request after server start. Fixed by capturing `const log = req.log` before the async boundary.

**How to apply:** Any `.then/.catch` that fires after `res.json()` must capture request-scoped variables (req.log, etc.) before the async boundary — they are not available in the closure after the handler returns.
