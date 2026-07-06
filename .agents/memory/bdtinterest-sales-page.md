---
name: /bdtinterest read-based sales page
description: A public long-form sales letter inside the snapback app, an alternative funnel angle to the webinar — and why the /big link IS shown directly here.
---

# /bdtinterest sales page

A public, no-auth long-form sales letter served by the **snapback** dashboard app
at `bdt.findbettertrades.com/bdtinterest`. It is a *different traffic angle* to the
`/freeaccess` webinar funnel: same offer, same free-access push, but read-based (no
video, no cue engine, no simulated chat).

## The key distinction from the webinar guardrail
The `webinar-funnel-guardrail` rule ("never reveal `www.findbettertrades.com/big`
before the scripted drop cue") is **scoped to the `/freeaccess` webinar only** — its
whole point is that attendees must earn the link by watching. On `/bdtinterest`
there is no video/cue engine, so the access link IS the CTA and is shown directly.
**Why:** the user explicitly asked for this page to push people straight to
`/big`. Do NOT apply the webinar link-blind machinery here.

## Conventions to keep
- It's a **public route** — registered in `App.tsx` BEFORE the catch-all
  `ProtectedLayout`, alongside `/login`. Anything after the catch-all is auth-gated.
- Offer copy must stay in lockstep with the confirmed offer model (see
  `bdt-webinar-offer-model.md`): 30-day trial of the FULL dashboard that LOCKS on
  day 31, then one-time $497 for 2 full years (anchor $1,994 = $997/yr x2), NOT a
  subscription, plus a lifetime/VIP hint. Offer figures are currently a local const
  on the page (drift risk — reconcile with the webinar `offer.ts` if numbers move).
- The claim link forwards ONLY whitelisted attribution params (`utm_*`, `aff`) from
  the incoming URL, defaulting to `utm_source=bdtinterest` when none are present.
- Honesty rules still apply: no fabricated testimonials/winners, never show RSI
  (use "the Dip" meter language), and keep the trading-risk disclaimer in the footer.

## The "Micheal" page-mode chat widget
A floating bottom-right "ask me anything" chat popup lives on this page, reusing the
webinar's Micheal persona/backend but via a second `mode` on the shared
`/webinar/chat` endpoint: `MichaelMode = "webinar" | "page"` (defaults to `"webinar"`
so the webinar path is untouched). Page mode reframes him as the on-page site
assistant (points people at the on-page "Free Access" button, no "keep watching Ben"
framing) and may cite recent winners.
- **Winners are REAL, never fabricated:** the widget pulls `useListSignals({status:"won"})`
  and passes pre-formatted strings; the bot sanitizes them but does not invent any.
- **`linkDropped:true` here** because the `/big` link is shown on this page (webinar
  pre-drop guardrail is `/freeaccess`-only, per above).
- The widget sends an **empty `name`** (no name gate, low friction). `name` in
  `WebinarChatInput` was therefore relaxed to allow empty (still required key, no
  `minLength`); the bot has a no-name branch. **Why:** a sales-page helper shouldn't
  gate on a name; webinar always sends a real name so no regression.
- Same persona guardrails as everywhere: no em dashes/semicolons in output, sparse
  emojis, never "RSI"/raw numbers, not financial advice.

## Imagery — which `@assets/bdt_renders/*` are safe on honest surfaces
The page is structured on the BEATS arc (Lead: hero + problem + fascinations; Body:
method + Dip Meter + feature grid + alerts/Summary/Sector-Radar showcases + the
one-signal-three-trades Playbook/Blitz section + discipline/proof stats; Offer:
offer box + value stack + VIP hint + FAQ + final CTA).
- **Safe to use** (product/feature mockups, no fabricated results): `dashboard`,
  `dipmeter`, `alerts`, `ai` (the "Big Dipper Summary" tablet), `radar`, `playbook`,
  `blitz`, `vip`.
- **NEVER use on any honest surface:** `track.png` (bakes in a fabricated "82% live /
  1,892 wins" scoreboard) and `community.png` (fake chat names + "1,250+ members"
  social proof). **Why:** both fabricate proof, violating the no-fake-testimonials/
  winners rule. Proof beats must use the honest backtest stats (70%+ WR / 2yr /
  PF 1.4+) with a "past performance ≠ future results" disclaimer, image-free.
