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
- **192-slide deck** in artifact `bdt-webinar`, BEATS arc. Originally 158; expanded to 192 in an "offer-juice" pass (24 templated text + 6 objection-handling + 6 special-layout slides). Typecheck + validate-slides pass; architect review PASS.
- **Offer-juice expansion beats (durable):** added a CoreToolkit recap, BonusesAll, a competitor-price Compare (numbers as `<Fill>` Ben-confirm chips), a two-card TwoYearMath ($997/yr planned vs $497 one-time), an objection-handling block right BEFORE the link drop, and several convenience/sector micro-beats. One idea per slide, big text — never pad with filler.
- **"DO NOT CLOSE THE PAGE" pattern:** a giant teal-type COMMAND slide sits BEFORE the link drop (showDipper=false, pad=false, two `<span className="block">` lines — no `<br/>`/`.map`). The REASON/explanation comes AFTER (Step 3 "do not close that page" + post-claim "I've set something up for you there"). Command first, reason later.
- **Objection section placement:** the "let me read your mind" + 6 objection slides sit just before the link drop (~pos 153→160) so doubts are cleared at the moment of decision.
- **Slide files are the source of truth.** The one-time generator (`scripts/gen-slides.cjs`) and `.outline.json` were DELETED — edit slide `.tsx` files directly; do NOT regenerate.
- Shared visual kit in `src/components/kit.tsx`; palette/fonts in `src/index.css` + `index.html` (favicon uses `%BASE_URL%`).
- **filename ≠ position (since the chat-slide inserts).** `slideLoader.ts` loads modules by manifest `filepath` and routes by manifest `position`; positions are independent of filenames. After inserting slides we renumbered manifest `position` only and did NOT rename the 142 `SlideNNN.tsx` files, so e.g. `Slide118.tsx` now sits at position 120. **The manifest is the lookup — always re-read `src/data/slides-manifest.json` to map a requested slide number to its file.** validate-slides is the integrity check.
- **Inserting a slide:** add a descriptively-named `.tsx` file, then in the sandbox splice a manifest entry (fresh `crypto.randomUUID()` id, `speakerNotes:""`) after the target position and renumber all positions contiguous. Restart the `artifacts/bdt-webinar: web` workflow before screenshotting (HMR unreliable on manifest/bulk edits).

## Resolved fills (Ben's confirmed answers — DONE)
- Compliance (Slide002): standard "trading is risky / not advice / past≠future" disclaimer.
- Founder: "Ben Losier — founder of the Big Dipper system and FindBetterTrades.com" (Slide014, photo still a Fill).
- Claim link: `www.findbettertrades.com/big` (Slide132/142 + chat-link slide).
- Free-now + **$497 for 2 years** framing (Slide125); value stack $999/$497/$497/$1,491/$497 = **$3,981 total** (Slide118 + bonus slides $497 each).
- **No fake chat messages in the deck.** Ben reads the REAL audience chat live during the webinar, so slides must NEVER render scripted chat bubbles/names. Chat slides use a clean centered headline + the `LiveChatCue` pill (not the legacy `ChatWall`). Do not reintroduce fabricated chat/testimonials.

## Still-open intentional `<Fill>` chips (await Ben)
- Blitz option #s (Slide006/026/079/103 + TradeCard `blitz` prop) — real options prices, Ben supplies.
- Slide117 reserve bonus slot. Ben's photo (Slide014).

## Chart + imagery direction (Ben's feedback)
- **The old candlestick chart looked fake/samey ("garbage candles") — REPLACED.** `kit.tsx` now exports `DipChart` (not CandleChart): a clean line/area **price** panel + a proprietary **"THE DIP" oscillator** panel beneath (shaded DEEP DIP / DIP ZONE bands). The Dip indicator is the hero — that's where Ben wants eyeballs. Shape is seeded per-ticker (dip location/depth/pre-drift/recovery curvature/noise) so no two charts look stamped. Oscillator = `(pmax - p)/(pmax - pmin)` (fills as price falls). Entry marker/guide anchor to the true price low (`entryIdx`), aligning with the dip peak. SVG uses `width:100% height:auto` + matching viewBox aspect (no stretch distortion); price-line labels clamp so TARGET doesn't clip at top.
- **NO STOP line on the chart — Ben's call.** "Our stop loss is never that tight." Chart shows ENTRY + TARGET only (removed STOP hline + `stop` calc). Don't re-add it.
- **Camera reserve box defaults OFF.** `Slide`'s `showCamera` defaults `false` (was the dashed "● You · Live" box top-right via `CameraReserve`). Ben handles his own camera placement; he disliked the placeholder. Pass `showCamera` explicitly only if ever needed.
- **Ben's real headshot** is in: `@assets/BEN_LOSIER_1782155452647.png` — used on the "Hi, I'm Ben" intro slide (`Slide014.tsx`).
- **Open idea (Ben suggested):** pull REAL completed-trade cards/numbers from the live snapback dashboard DB (`@workspace/db` signals, entry/target/dates of actual won trades) instead of seeded simulated charts. Feasible since same repo. Offered to Ben — confirm before wiring (would make the trade slides use genuine track-record data).
- **Trade-type mix:** `TradeCard` has `variant` — `"aggressive"` (Shares + Blitz option) vs `"standard"` (shares-only stock trade). Ben: don't take the Blitz every time; mix shares/standard/aggressive but keep MANY aggressive. Currently SHOP+ARM are standard, rest aggressive.
- **Real dashboard image in deck:** `attached_assets/bdt_dashboard_1782154815409.png` (real UBER/QQQ/SOFI option cards) imported via `@assets` alias (configured in `vite.config.ts`) onto the dashboard-reveal slides (Slide094/096). Use real screenshots, never AI-fabricated dashboards.
- BDT logo assets exist: `attached_assets/big_dipper_trades_transparent_*.png` (newest: `_1782156282988`), `bigdipper_trades_square_*.png`.
- **SUPERSEDED — feature/bonus slides now use Ben's OWN premium pre-rendered mockups, NOT CSS-framed screenshots.** Ben supplied 10 pre-rendered device mockups (device frame + BDT branding baked into the PNG) in `@assets/bdt_renders/` (dashboard/alerts/dipmeter/track/ai/vip/radar/playbook/blitz/community). They arrived with WHITE backgrounds + no alpha → ran `remove_image_background_tool` on all 10 so they're transparent (Ben's explicit instruction: "background must be TRANSPARENT not white"). Each is a 1254×1254 square with the device centered in transparent margins.
- **ProductRender vs DeviceFrame convention (kit.tsx):** use **`ProductRender`** (plain `<img>` + teal radial glow + grounding drop-shadow, NO CSS frame) for the pre-framed `bdt_renders/*` PNGs — wrapping them in `DeviceFrame` would DOUBLE-FRAME. Use `DeviceFrame` only for raw/unframed screenshots. `DeviceStackHero` composite was also rewritten to lay out the transparent renders as plain imgs (dashboard center, track+ai flanks, radar+dip tablets, alerts+blitz phones).
- **Render slide mapping:** Dashboard(108)=dashboard, Alerts(109)=alerts, Dip meter(110)=dipmeter, Tier rankings(111)+Track record(118)=track (reused), Summary(112)=ai.png (file kept name `ai.png`; render is Ben's "BIG DIPPER SUMMARY" tablet), VIP(113)=vip, Sector Radar(115)=radar, Playbook(116)=playbook, Blitz(117)=blitz, Limited-group(130)=community. Positions are manifest positions, not filenames (Slide106.tsx=pos108, etc.).
- **Render sizing rule:** because each render is a square with transparent margins, on-screen device size depends on how much of the square the device fills — tune per-image with `className="max-w-[Nvw]"` (phones ~25vw, tablets ~30vw, laptop/monitor ~40vw) and verify by screenshot.
- **DONE — EFC "Income Machine" all-devices hero built.** `kit.tsx` now exports `DeviceStackHero` (absolute-positioned composite: 1 desktop center + 2 laptops + 2 tablets + 2 phones, all real screenshots, radial glow, optional `freeAccess` FREE ACCESS! badge). `DeviceFrame` gained realism (phone dynamic island + side buttons, tablet camera dot, laptop webcam/hinge) and a new `desktop` kind (monitor + neck + foot stand). Used on the recap hero (pos 122, no badge) and the closing FREE ACCESS slide (pos 145, `freeAccess`).
- **Premium mockup polish (Ben: "make them unique/premium, not just a copy of my reference").** Don't literally clone the EFC image — deepen the brand. Approach that worked: `ScreenGloss` (diagonal glass-sheen overlay inside every `DeviceFrame` screen — screen container must be `relative` + `overflow-hidden`; gloss `z-[6]` stays below phone island `z-10`), rim-lit metal bezels (brighter top gradient + inset top white line / bottom inner shadow in the shared `glow`), per-device `drop-shadow` filters + a blurred "floor" ellipse to ground the stack, and the on-brand `<BigDipper>` woven behind devices over a layered key-light + vignette backdrop. **Hero slides using `DeviceStackHero` should set `showDipper={false}`** so the slide's default bottom-left dipper doesn't double up with the hero's own constellation.
- **Slide `pad={true}` reserves a huge `pt-[17vh] pb-[9vh]` band** (presenter-camera headroom). Full-bleed hero slides (DeviceStackHero + headline + CTA + URL) clip top/bottom under it — use `pad={false}` and add your own modest `px/py`, then tune `vw/vh` so all elements fit one 16:9 viewport. The closing FREE ACCESS slide does exactly this.
- **AI text still unreliable:** even with a no-text negative prompt, AI book render leaked a readable "Trading Guide" cover + minor gibberish spine. Acceptable for a book cover; never rely on AI for real-UI screens.
- **AI feature is REBRANDED to "Summary" in the deck** (Ben: "AI insights sounds cheap"). The per-signal write-up is now called **Big Dipper Summary** (sub-labels: Market Outlook / Trend / Setup). Note the live dashboard labels the same feature **OUTLOOK** (ticker-detail.tsx, VIP-gated) — "Summary" is the deck-facing name Ben chose via his re-rendered mockup. When touching this feature copy, never write "AI insights." Updated everywhere: Slide110 (pos112) headline "A plain-English Summary on every signal", Slide120 (pos122) hero headline word, Slide118 value-stack row, and the matching `slides-manifest.json` title/description entries (manifest carries duplicate copy — must edit in lockstep with the slide TSX or grep finds leftovers).
- **Reserve bonus (pos 119) is Ben's to fill.**
- **Copy fix:** offer-stack slide now reads "The Big Dipper Dashboard — 70+ tickers…" (was "Full dashboard"). Ben wants it always called "the Big Dipper Dashboard," not "full dashboard."

## Close rebuild — Nate-architecture, honest (durable)
- **`src/data/offer.ts` is the SINGLE SOURCE OF TRUTH for every dollar figure + the claim URL** (value stack line-items, total, annual anchors, free label, 2-year $497, competitor anchors). Ben edits numbers in ONE file and the whole close updates. All figures are flagged placeholders until Ben confirms. When adding any price to a close slide, put it in `OFFER`, never hardcode.
- **Close order (pos 120→158):** recap-hero · others-charge · value-stack · $5k/yr · cost-to-build×4 (build/data/time/diy) · price-ladder · cost-today · FREE · not-a-trial · full-access · why-free · no-risk · limited-group · spots-gone · lowest-ever · dont-sidelines · LINK DROP · how-to-claim · click-link · first-signal · dont-close · lock-in · 2yr-upgrade-card · grandfathered · upgrade-urgency · proof-receipts · Q&A×6 · trade-dip · final-CTA (lifetime beat removed per Ben).
- **Honesty rule for scarcity (brand-critical):** never assert absolute one-time/"it's gone"/"offered once" claims unless the funnel literally enforces them. Use conditional copy — "you may not see this offer again", "you'd likely pay the going rate". Location-based truth ("only on that next page") is fine; fake time-scarcity is not.
- **No testimonials → `SlideProofReceipts`** carries the proof beat honestly: backtested 82% WR / 2,500+ signals / 70+ tickers / PF 1.4+ with a "past performance does not guarantee future results" disclaimer. Never reintroduce fabricated social proof.
- **LIFETIME TIER REMOVED per Ben — deck sells ONLY the FREE-today + two-year ($497) special.** Ben: "we aren't mentioning lifetime" / "stick with what they know, the two year special." The 3 lifetime slides (intro/card/urgency) were deleted and `OFFER.lifetimePrice` removed. Do NOT reintroduce a lifetime tier or any third price anywhere (final CTA, grandfathered, upgrade-urgency).
- **Final CTA (Slide142.tsx, always the LAST slide) = 2-tier offer ladder** (Today FREE / Lock in 2yrs $497), NOT a 3-tier ladder and NOT a `DeviceStackHero`. Ben found a 3-price final slide "way too confusing" — keep it to the two-year special only. The device hero overflows the 16:9 frame when stacked under the offer ladder, and the recap hero (pos 120) already shows the device stack — don't duplicate it on the final slide.
- **`<Fill>` chips are the intentional Ben-review markers** on genuinely-unconfirmed items (competitor comparisons, any unconfirmed price/anchor). They must be removed before any live/export of the deck. Core anchors are flagged in `offer.ts` comments, not on-slide, to avoid chip clutter.
- **Free→paid bridge must resolve the "pay to unlock the free thing" trap.** The honest, coherent model (the ONLY one where the paid "2 full years / lifetime" tiers make sense): FREE = full-featured early-access window you claim today, NOT guaranteed at this price forever; PAID locks in a DURATION at today's rate — it does NOT unlock features. Bridge arc (pos 143→145): (1) deliver + protect promise ("yours now, free, nothing to unlock"), (2) honest reason the price exists (live data + servers cost money monthly → free can't stay open at this price forever), (3) optional lock-in card + value anchor (going rate/yr vs one-time for two years). **Consistency trap:** any "free stays free" reassurance contradicts the "can't keep free at this price forever" line — phrase reassurance as "the access you claimed today is yours to use; this just locks it in for two years," never "stays free [forever]."
- **Founder credibility in the personal-model beat:** Ben OWNS the product, so "I bought/locked mine in myself" is NOT credible. Adapt the reference's "I went ahead and made an upgrade myself" honestly as "I went ahead and BUILT you an upgrade" + "if I were in your seat, I'd take it" (he built the option; he doesn't buy his own product).
- **Persistent claim-reminder banner** (`ClaimReminder` in kit.tsx) shows on every slide AFTER the link drop (from ≈pos 140 through the final slide) via a `showClaim` prop on the `Slide` shell. **It MUST stay top-left** — Ben's live camera overlays the TOP-RIGHT (same zone `CameraReserve` marks). Driven by `OFFER.url`; copy is "GO TO {url}" + "or click the link in the chat now →" (NO phone number — Ben has none). Position-based auto-injection isn't possible because `App.tsx` is the contract file and slides don't know their position, so the per-slide prop is the maintainable pattern. To extend the banner to more slides, add `showClaim` to their `<Slide>`.
- **"Grandfathered in" move (Nate reference) must be SCOPED + CONDITIONAL.** `SlideGrandfathered` (sits right after the 2yr card): grandfathering only locks the term sold (two years for $497), NOT indefinite renewal — never "for as long as you stay." Future price rises must be conditional ("price will likely climb for new members", "later buyers may pay more"), never absolute ("the price goes up / everyone pays more") — that's the manufactured-scarcity the brand forbids. Repeat the two-year scope anywhere "grandfathered" appears (incl. the real order page).
- **Conditional-pricing lockstep (architect-caught).** Whenever the two-year math is phrased as *planned/conditional* ("the going rate we're planning", "if that's where we land"), EVERY other slide touching the same numbers must match. The upgrade card ("The going rate is $X/year. …for less than one year costs") and upgrade-urgency headline ("This price is only on that page") were hard/absolute and had to be softened to "The planned rate is $X/year. If that's where we land…" and "This may be the only page where you see this price." **Why:** mixing one asserted-future-price or absolute-scarcity slide into an otherwise-conditional close reintroduces exactly the manufactured-scarcity/over-claim the brand forbids. **How to apply:** after editing any price/scarcity copy, grep the whole close for sibling slides (upgrade card, urgency, grandfathered, final CTA) and re-phrase them in lockstep before validating.
- **Free product → the #1 conversion is the CLICK to the next page, not the upgrade itself.** Upsells live on the post-opt-in page, so the webinar's job is (a) get them to click the link NOW while live, (b) keep them on that next page. Honest priming used on the click slides: "claim your free access, then keep that next page open — I've set something up for you there" (sets expectation there's an optional upgrade next; safe because pos 143 already said "nothing to unlock"). Never claim the next page is only free access.

## Refinement-pass lessons (durable)
- **CSS animation-shorthand collision:** two `.anim-*` utility classes that each set the `animation` shorthand (e.g. `anim-fade` + `anim-glow`) clobber each other — last-defined rule wins, so a fade-in element with `opacity:0` start gets stuck invisible. **Fix:** nest them on separate elements (outer does fade, inner does glow), never stack on one node. `index.css` has a `prefers-reduced-motion` guard that resets all `.anim-*`/`.bd-*` to resting state.
- **Vite HMR is unreliable for bulk static-slide edits** (codemods touching many `SlideNNN.tsx`): the shell/kit reloads but slide modules render stale. Always restart the `artifacts/bdt-webinar: web` workflow before screenshotting after bulk slide edits.
- **Trade slides show a real chart now:** `TradeCard` embeds `CandleChart` (deterministic seeded dip→snapback candles with entry/stop/target lines, seed = ticker). The snapback dashboard is **auth-gated (email login)** so real ticker-detail screenshots aren't possible — recreate the dashboard look in-kit instead.
- **News headlines:** `NewsWall` renders paraphrased *factual* April-2025 tariff-crash headlines as tilted red "BREAKING" cards (generic "Financial press" attribution — never fabricate a named outlet's verbatim headline, never hotlink copyrighted news screenshots). Used on Slide090.
- **Eyebrows fully removed:** both `<Kicker>` components AND manual numbered section eyebrows ("THE LEAD/BODY/OFFER · NNN") are stripped deck-wide per Ben's "no slide numbers" feedback. Slide shell centers content + reserves top-right `CameraReserve` box (`showCamera`, default true; opening slide sets it false).
