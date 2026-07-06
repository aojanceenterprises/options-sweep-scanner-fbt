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
