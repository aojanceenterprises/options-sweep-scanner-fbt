---
name: BDT Webinar + Slide Deck project
description: Evergreen webinar funnel + sales slide deck for Big Dipper Trades, modeled on the BEATS framework and Nate Tucci's "Income Machine" deck. Presenter is Ben.
---

# BDT Webinar + Slide Deck project

A separate marketing workstream from the trading dashboard. Goal: an **evergreen webinar** (Ben records a video; viewers join it; access to the offer is only granted through the webinar when released "for free").

## Deliverables
1. **Sales slide deck** Ben presents in the webinar. Must reuse the dashboard's visual style (same background, same styling) with **big, large text on each slide** — one idea per slide (Income Machine style).
2. **Custom webinar page** ("BDT — Find Better Trades"): email capture, live elements popping up, and a **fake live "support chat"** where viewers think they're chatting with "Michael from support" — actually AI generating insightful answers in Michael's voice (must NOT read as AI).

## Framework: BEATS
Marketing deck framework (template at `attached_assets/BEATS_TEMPLATE_FOR_WEBINAR_PROMOS_*.docx`). Three sections:
- **Lead** (What's In It For Me): pattern interrupt, trigger BS (big promise), demonstrate result, drop credibility, tease unique element (Mechanism/FON/Catalyst), expand opportunity, fascinations.
- **Body** (How Is This Possible): intro guru + credibility/discovery story, super problem, "winter is coming", reveal the FON (the key insight that makes it all possible), intro the Mechanism/System, reveal mechanism criteria, putting it all together + closing catalyst. Demonstrate every beat with a trade.
- **Offer** (How Do I Start): intro service, USP, deliverables, premiums, value stack / price anchor, guarantee / risk reversal, optional bonus/urgency, link drop, Q&A.

## Style reference: "Income Machine" deck
By Nate Tucci & Graham Lindman (Prosperity Pub), ~669 slides. Full readable extraction at `attached_assets/income_machine_replit_readable_*.docx`. Hallmarks: very short punchy one-idea slides, big text, builds curiosity, "free" offer (no CC required), three risk tiers (Conservative/Balanced/Aggressive ~ $250/$500/$1000), and a 2-year-access value-stack reveal at the end. Our deck is **Ben's offer, not Nate's** — do not copy Income Machine specifics, just the structure/flow.

## Proof assets we can use
- Real backtest + live trade history from the dashboard (~2900 backtest signals, ~82% WR; live trades too).
- Story angle: e.g. "back in April/May when the market tanked, the Big Dipper fired a fast-action alert on AMZN/SPY/QQQ → target hit 3 days later."
- Ben can supply **real historical options entry/take-profit prices** for specific dates (give him the dates) to plug into slides for authenticity. Options prices are NOT auto-fetchable — Ben provides them.

## Deck content locked from Ben (Lead + Body)
- **Three trades on ONE signal = the "Choose Your Path" core offer** (mirrors Income Machine's Conservative/Balanced/Aggressive):
  - Standard = the **stock trade** (conservative).
  - Aggressive = the **"Blitz" option trade**.
  - A **middle/balanced** trade type still needs defining (gap).
- **Big promise / core angle:** convenience — when a dip happens you don't have to scroll social media or stare at watchlists all day (esp. while at work/busy); the system catches the stock *as it recovers into a solid trade*. Ben uses this "you don't have to sit and stare" angle a lot and it fits well here.
- **Ben's credibility:** 7+ years trading dips; lifelong chart nerd known for loving pullbacks/breakouts; this is his top pullback strategy; thousands of traders have been through his systems and love them; he's built several known/loved systems; his own trading has been on point the last several months centered on this system.
- **Opportunity framing:** NOT a trade every day — but when signals come they're high-quality, worth paying attention to.
- **Super Problem:** pullbacks that keep pulling back (knife-catching). System's edge = it waits for the recovery/"Rip" confirmation.
- **Keep the mechanism SIMPLE — do NOT reveal the bones.** Never say "RSI" (see dashboard rule — it's "the Dip"). Frame as: we made something complex simple; you can't replicate this on your own.
- **"Winter is coming" / why-it's-worse beat = the Microsoft rejection story.** Ben wanted MSFT in; the system said no because the track record didn't clear the bar (MSFT/MSFU both failed PF≥1.4 & exp≥0.8 — it grinds, doesn't snap). Use this to prove the system has *standards* and rejects bad setups — that discipline is the differentiator.
- **Demonstrate pattern Ben loves:** show a setup ("back in May/June, this is what you'd have seen" — chart screenshot) → "a couple days later, boom, here's the result." Pair with real news headlines (e.g. "SPY dipped on [headline] → we nailed the trade"), like Nate did.
- **Honesty edge over Nate:** his proof is "20/20 hindsight"; BDT has a live time-stamped track record. Lean on "a scoreboard, not hindsight."

## Sector angle (big differentiator — Ben loves this)
- The system watches **sectors** (AI, space/space-race, retail, etc.). When a whole sector crashes then starts to **revive**, the system is already watching for the dip-recovery and nails it.
- "AI bubble" beat: every time the market looks like it's dying, BOOM it recovers — as long as it stays in bullish territory this system rocks.
- Timely demo buckets: recent **AI trades**, recent **space-race trades**, **tariff-crash** trades. Hit all the big sector talking points.

## Offer section direction (from Ben)
- Model it on Nate's offer flow: present it as a **~$5,000 service given away for FREE**, then the **2-year access** reveal exactly the way Nate framed it, then strong bonuses mapped like Nate's.
- **No testimonials — never fabricate them.** None exist (first time running this). Do not invent social proof.
- **Premiums = turn every feature into a premium.** Each dashboard element becomes a stacked bonus: the **sector view**, the **3 trade types per signal** (stock / Blitz / middle), the card's data elements, tiers, the Dip meter, AI insights, Fast-Action alerts, etc.
- Draft the full offer (deliverables list, USP/promise, value-stack $ line items, bonuses) **inside the outline** for Ben to edit — he refines rather than supplying final copy.
- Still pending from Ben: real **options prices** for the 8 hero trades (for the leveraged "wow" numbers) — can build with placeholders and swap in.

## Build params (FINAL — confirmed by Ben)
- **Deck length: 100+ slides** (NOT ~700 like Nate). One idea per slide, big large text, don't overload each slide.
- **Background = the dashboard's Big Dipper background.** Reuse the dashboard's look directly.
- **Palette: white + teal** (dashboard colors). Big bold fonts.
- Show **dashboard-style cards** representing the real data on slides (don't need literal screenshots — recreate the card look). Ben can supply images as needed.
- Slides artifact = React + Vite (slides skill); slides in `src/pages/slides/`, manifest at `src/data/slides-manifest.json`. Static assets need `import.meta.env.BASE_URL` prefix.

## Build sequencing
- **Build the SLIDE DECK first, webinar page later.** Ben will keep feeding offer-section detail; the Lead/Body are well-defined but the **OFFER section is not dialed in yet** (deliverables, USP/promise, value stack, price/free framing) — wait for Ben before finalizing the close.

## Working rules
- **PLAN/ideate first — do NOT build the deck immediately** when Ben is still feeding info.
- **Never delete anything from the dashboard.** Dashboard is ~feature-complete; Ben may still request small updates.
- Offer is pitched **100% free** (free 2-year access style), but the **value stack must be real**.
- Ben is the guru/presenter; he'll provide a bio and a photo to feature in the deck.

## Build status (deck shipped)
- 142-slide deck built in artifact `bdt-webinar`, BEATS arc (LEAD 1-28 / BODY 29-94 / OFFER 95-142). Typecheck + validate-slides pass; architect review PASS.
- **Slide files are now the source of truth.** The one-time generator (`scripts/gen-slides.cjs`) and `.outline.json` were DELETED — edit `src/pages/slides/SlideNNN.tsx` directly; do NOT regenerate.
- Shared visual kit in `src/components/kit.tsx`; palette/fonts in `src/index.css` + `index.html` (favicon uses `%BASE_URL%`).
- Intentional amber `<Fill>` placeholder chips await Ben: 8 Blitz option #s, value-stack $ amounts, compliance line, Ben photo/name, webinar link, dashboard screen placeholders.

## Refinement-pass lessons (durable)
- **CSS animation-shorthand collision:** two `.anim-*` utility classes that each set the `animation` shorthand (e.g. `anim-fade` + `anim-glow`) clobber each other — last-defined rule wins, so a fade-in element with `opacity:0` start gets stuck invisible. **Fix:** nest them on separate elements (outer does fade, inner does glow), never stack on one node. `index.css` has a `prefers-reduced-motion` guard that resets all `.anim-*`/`.bd-*` to resting state.
- **Vite HMR is unreliable for bulk static-slide edits** (codemods touching many `SlideNNN.tsx`): the shell/kit reloads but slide modules render stale. Always restart the `artifacts/bdt-webinar: web` workflow before screenshotting after bulk slide edits.
- **Trade slides show a real chart now:** `TradeCard` embeds `CandleChart` (deterministic seeded dip→snapback candles with entry/stop/target lines, seed = ticker). The snapback dashboard is **auth-gated (email login)** so real ticker-detail screenshots aren't possible — recreate the dashboard look in-kit instead.
- **News headlines:** `NewsWall` renders paraphrased *factual* April-2025 tariff-crash headlines as tilted red "BREAKING" cards (generic "Financial press" attribution — never fabricate a named outlet's verbatim headline, never hotlink copyrighted news screenshots). Used on Slide090.
- **Eyebrows fully removed:** both `<Kicker>` components AND manual numbered section eyebrows ("THE LEAD/BODY/OFFER · NNN") are stripped deck-wide per Ben's "no slide numbers" feedback. Slide shell centers content + reserves top-right `CameraReserve` box (`showCamera`, default true; opening slide sets it false).
