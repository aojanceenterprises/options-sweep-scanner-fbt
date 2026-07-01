---
name: Live alert/notification system
description: Toast+chime alerts for trade entries/closes/big movers — polling diff engine, tier gating, and a cross-hook-instance mute pitfall.
---

## Design
- Toast popups (existing shadcn `useToast`, bottom-corner, TOAST_LIMIT=1 gives natural rate-limiting) + a Web Audio oscillator chime, for three event kinds: new signal entry, trade closed (win/loss), and a "big mover" ticker (positive `changePercent` crossing a threshold only — never negative moves).
- Engine polls `useListSignals`/`useListTickers` and diffs against an in-memory ref snapshot to detect transitions. Cold start must populate the baseline silently (no alert) or every pre-existing active signal/mover alerts on first load.
- Anti-flood: only the single highest-priority event (close > entry > mover) is surfaced per poll tick; other simultaneous candidates are marked "seen" and dropped rather than queued. **Why:** a backlog queue would let a quiet afternoon suddenly replay a pile of missed morning-open alerts — that's its own kind of spam, worse than silently dropping a rare simultaneous duplicate.
- Tier gating: VIP (pro/lifetime) = all 3 kinds unlimited. Standard/2-year = entry + mover only, rationed via a weekly counter (mirrors the existing weekly-ticker-peek pattern), then a one-time upgrade nudge toast. Free/none = nothing.

## Pitfall: two independent hook instances of the same persisted toggle go stale relative to each other
A mute toggle backed by `useState` + localStorage, called from two different places (one in the UI button, one inside a background-polling hook), are **separate React state instances** — toggling one does not update the other's in-memory value, even though both read/write the same localStorage key. The polling hook kept playing/muting sound based on its own stale copy until a full remount.
**Why:** `useState` initializes once from storage; there's no built-in cross-instance subscription (no `storage` event listener, no context) unless you add one.
**How to apply:** for any persisted setting read by a background/polling hook (not just the UI control that toggles it), read the value fresh at the moment of use (a plain function reading localStorage directly), not via a cached `useState` value from a second hook call. Reserve the reactive `useState` copy for the UI control that needs to re-render on toggle.
