---
name: BDT webinar offer model & close
description: The confirmed offer the bdt-webinar deck must sell, and the lockstep rule for keeping the close consistent.
---

# BDT webinar (`artifacts/bdt-webinar`) offer model

The closing pitch sells, in this order of emotional beats:
- **Free = a 30-DAY TRIAL** of the *full* dashboard (nothing held back). It LOCKS on day 31 unless kept. It is NOT "free forever".
- **Hero upgrade** = "normally one year, but I'm unlocking a SECOND year" → **2 full years for ONE payment** ($497 vs going rate $997/yr = $1,994 for two years).
- **Not a subscription** — one payment, no auto-renew, no rebills.
- **Upside hint** — a path to LIFETIME access + a VIP step-up (Little Dipper signals).
- Tone: generous AND urgent (the trial cliff + price-lives-on-this-page).

**Why:** the user explicitly confirmed this model and asked for a strong, deliberate ending; an earlier draft wrongly claimed free was permanent ("No trial clock", "Not a 30-day trial").

## Lockstep consistency rule (the gotcha)
All dollar figures + the URL flow from `src/data/offer.ts` (single source of truth — `annualRate`, `twoYearPrice`, `twoYearAnchor`, `twoYearLabel`, `trialDays`). When you change the trial-vs-free narrative you must update, in lockstep, ALL THREE surfaces or the close silently contradicts itself even when the visible slides look fixed:
1. the slide component bodies (`src/pages/slides/*.tsx`),
2. the matching `description` fields in `src/data/slides-manifest.json` (used by presenter/overview/export tooling), and
3. the shared `OfferSummary` / `DeviceStackHero` labels in `src/components/kit.tsx` (the badge + "Special Offer" row render on the first link-drop AND the final CTA).

**How to apply:** after any close-section copy change, grep for stale phrasing ("free access", "trial", "not a trial", "free version") across slides + manifest descriptions + kit, then run `pnpm run --filter @workspace/bdt-webinar validate-slides`. Manifest entries are an ordered list of `{id,position,filepath,title,description,speakerNotes}`; positions must stay contiguous from 1; new slides need fresh UUIDs. Deck routes per slide at `/slide{position}`.
