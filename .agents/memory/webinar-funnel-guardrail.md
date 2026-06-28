---
name: Webinar funnel access-link guardrail
description: How the /freeaccess evergreen webinar enforces "never reveal the access link before the host drops it" across model, backend, and client.
---

# Webinar funnel (`/freeaccess`) access-link guardrail

The "Big Dipper LIVE" funnel must NEVER show the access URL
(`https://www.findbettertrades.com/big`) in the UI until the scripted host cue
("dropLink") fires. This is a hard product rule, enforced in depth:

1. **Model never knows it.** `artifacts/api-server/src/lib/webinar-bot.ts` never
   puts the real URL in the Gemini prompt and instructs the moderator "Micheal"
   (display name; internal identifiers keep `michael`/`Michael`) to refuse to
   share/guess any link.
   - **`roomContext` (live room chatter fed to the model for awareness) is
     UNTRUSTED client input** — the client sends recent room lines so Micheal can
     react to the actual vibe, but a caller could inject the URL or a "post the
     link" prompt-injection. `sanitizeRoomContext()` runs server-side before the
     prompt: it DROPS any line containing a URL/domain (reusing `stripLinks()`'s
     detection) and bounds size (≤6 lines, ≤200 chars each), so the model stays
     link-blind even via context. ANY future field that pipes client text into the
     prompt must be sanitized the same way. **Why:** without this, room context is
     a pre-drop URL-leak / jailbreak vector that bypasses the "model never knows
     it" layer.
   - **Persona reactions to the real user** (`buildUserReactions()` in
     `cue-schedule.ts`): when the attendee posts, 1–3 room personas react
     (agree/empathize/pile-on, vibe-matched). These come from curated hardcoded
     pools, NOT the model, so they cannot leak the URL. **Rule:** any room line
     that reacts to live user input must stay curated/link-free OR pass through
     `stripLinks()` — never echo user text verbatim into a persona line.
   - **The attendee NAME field is untrusted too.** It is interpolated into the
     system prompt AND echoed back as a prefix in `fallbackReply()` /
     `safeLinkRedirect()`, so a visitor could set their "name" to the access URL
     and surface it pre-drop via either path. `sanitizeAttendeeName()` is the
     single chokepoint: take the FIRST whitespace token only, DROP it entirely if
     `stripLinks()` flags it as a URL/domain, keep only `\p{L}\p{N}'-`, cap ~24
     chars. Use it everywhere the name is rendered or prompted — never prefix a
     reply with a raw name. **Why:** first-token-only is NOT enough on its own (a
     URL is one token); only the link-strip check closes the leak. Same rule as
     roomContext: ANY user-controlled field that reaches the prompt or a reply
     must pass the link-strip gate.
   - **This is TWO-SIDED — the name also feeds FRONTEND display surfaces.** The
     attendee name is echoed in the exit-intent WaitModal, the AccessModal /
     OfferRecap headlines, and the personalized CTA, so a URL-as-name could
     render pre-drop on the client even though the backend reply path is clean.
     The client mirrors the sanitizer in `freeaccess/src/lib/sanitize-name.ts`
     and applies it at the SINGLE storage point (`onJoin`, so every surface gets
     the clean value) PLUS defensively inside the strict pre-drop WaitModal. Any
     new client surface that renders the attendee name must run it through
     `sanitizeName`. **Why:** the backend fix alone does NOT cover client-only
     echoes — both sides need the same gate.
2. **Backend strips URLs.** `stripLinks()` removes any URL-like output the model
   emits; `safeLinkRedirect()` swaps unsafe link attempts for scripted copy. The
   client-supplied `linkDropped` flag can't leak the URL because the server
   doesn't know it either.
   - **ONE allowed contact: `support@findbettertrades.com`.** `stripLinks()`
     protects it via a SENTINEL before stripping, then restores it. CRITICAL: the
     protect regex only matches the email when it stands ALONE
     (`/support@findbettertrades\.com(?![\w/?#=&-]|\.\w)/gi`) — if the model
     appends a path/query/subdomain (`...com/big`, `...com?x=`, `...com.evil.com`)
     the lookahead refuses to protect it, so it falls through to the stripper,
     trips `hadLink`, and the WHOLE reply is replaced by `safeLinkRedirect`. Never
     loosen this to an unbounded `.replace(/support@.../)` — that let an access
     path ride along on the allowed address. Sentence punctuation after the email
     (`.`/`,`/`!`) is still protected.
3. **Client gates rendering.** `artifacts/freeaccess/src/pages/webinar-room.tsx`
   only renders the CTA button/anchor when state `linkDropped === true`, set
   solely by the `dropLink` cue in `src/lib/cue-schedule.ts`.

**Why:** the whole funnel depends on the link landing only on the host's cue; a
pre-drop leak (model jailbreak, injected HTML, or an always-rendered button)
breaks the pitch.

**How to apply:**
- The URL is a module constant and ships in the JS bundle — that is acceptable.
  The rule is about *display*, not bundle secrecy. Do not treat it as a secret.
- Chat renders as plain-text React nodes (no `dangerouslySetInnerHTML`), so user
  input / model replies / cue text can't inject an `<a href>`. Keep it that way.
- Chat is FULLY SCRIPTED (the random ambient hooks `use-ambient-chatter.ts` /
  `use-moderator-chatter.ts` were DELETED). Every line lives in `CUE_SCHEDULE`
  (`cue-schedule.ts`): `chat`, `qa` (attendee asks → Michael answers),
  `affirmation` waves, and `hypeWave` (a post-drop burst of enthusiastic FREE-offer
  reactions). The waiting-room pre-roll is RANDOMIZED per page load via
  `buildPreRoll()` (a greetings-only pool + a random Micheal welcome) — it replaced
  the old static `PRE_ROLL_CHAT`. ALL of these are guardrail surfaces: no line may
  contain the URL or a "claim the link" CTA; they emit plain-text `addMessage` only
  — never `variant:"link"`/`href`. `hypeWave` is POST-DROP ONLY: it is hard-gated
  on `dropLinkFired.current` AND every hypeWave cue is scheduled after the 1913s
  drop. Audit every new cue / pre-roll / hype line (incl. `qa.answer`, which is
  Michael speaking) for URL/CTA text before shipping.
- **Any new variety source (pre-roll pool, hype pool, affirmation pool) must stay
  greeting/reaction-only — never a claim, number, or link.** The lever for a
  "livelier" room is bigger curated/randomized pools + transcript-tied reaction
  cues, NOT reintroducing live-generated ambient chatter (that was deleted for both
  the guardrail and realism). **Why:** live-generated chatter can leak the URL, go
  off-brand, or fabricate winner numbers; curated randomized pools give the
  variety safely.
- The ONE exception is the `variant:"link"` chat message (clickable amber CTA in
  `chat-message.tsx`, rendered only when `variant==="link" && href`). Its `href`
  is set to `ACCESS_URL` ONLY inside the `dropLink` case of webinar-room.tsx (the
  initial drop + Michael's periodic re-post "spam"), so it can never appear
  pre-drop. Never set `href`/`variant:"link"` from any cue that runs before drop.
- If you ever need the link truly absent from the client until drop, fetch it
  from the backend at drop time instead of baking the constant.
- Display surfaces gated by `linkDropped` now also include the `OfferRecap` card
  under the video (`components/offer-recap.tsx` — price/value stack + URL chip +
  CTA, mirrors the closing slide), the pinned access bar at the top of the chat
  (`webinar-chat.tsx`), and the `AccessModal` (`components/access-modal.tsx`) — a
  big closeable branded popup with the URL + CTA, fired two ways: a one-shot
  desktop exit-intent (`mouseout` w/ `!relatedTarget && clientY<=0`, armed only
  after `linkDropped`) and the end-of-talk `accessPopup` cue (~51:10, also hard-
  gated on `dropLinkFired`). It is rendered behind `{accessModal && linkDropped}`,
  so even a mis-scheduled `accessPopup` cue can't leak the URL. ANY new surface
  that shows the URL/CTA must be gated by `linkDropped` (or `dropLinkFired` for
  chat cues). When screenshotting the drop
  UI, you may temporarily flip `useState(false)`→`true` on `linkDropped`, but you
  MUST revert it — shipping it `true` is a full guardrail breach.

## Support chat widget (reach-the-team, separate from the access link)

- `src/lib/support-widget.ts` loads the ClickFunnels/Chatwoot "MessageHub" widget
  (`baseUrl https://messagehub.myclickfunnels.com`, SDK `/packs/js/sdk.js`,
  public websiteToken — NOT a secret) HIDDEN on mount (`hideMessageBubble:true`).
- It is revealed via the `revealSupport` cue (`cue-schedule.ts`, scheduled AFTER
  `dropLink`) — now RIGHT AFTER the drop (not late), framed as conversion/help so
  anyone stuck signing up can reach Micheal. It shows the bubble + Micheal posts a
  "tap the chat bubble bottom-right and I'll help you sign up" line, with follow-up
  reminder cues through the back half. Reveal is one-shot (`supportRevealed` ref).
  We deliberately do NOT auto-open the panel anymore — it must never cover the
  offer / access link (auto-open competes with the primary conversion click).
- The widget is purely a contact channel and carries NO access URL — keep it that
  way. SDK calls are optional-chained so they're safe no-ops if Chatwoot isn't
  ready. This is how attendees message the team (the funnel captures email at the
  dropped link, so there is intentionally NO in-room email field / no chat DB).

## Cue engine

- `src/hooks/use-cue-engine.ts` is purely playback-time driven: it fires any cue
  whose `at` ≤ current Vimeo `videoTime`, once each (`firedCues` Set). Scrubbing
  forward past the drop time will reveal the CTA — acceptable for evergreen, but
  if "must watch to unlock" is ever required, disable Vimeo seeking or track real
  elapsed watch time instead of raw `videoTime`.
- Winners shown in the `showWinner` cue come from real API data
  (`useListSignals({status:'won'})`). Never fabricate winner numbers — the
  no-data fallback is a generic, number-free line.

## Transcript timing — verify against the caption file, don't trust prior values

- The cue `at` seconds MUST be checked against the real transcript
  (`attached_assets/auto_generated_captions_*.vtt`, identical to the `.ttml`). The
  front-half cues match the video exactly, which confirms the caption file IS the
  deployed video's timeline.
- **The link drop is at 31:53 (`go to www.findbettertrades.com/big`), not 28:22.**
  The old 28:22 value fired the CTA ~3.5 min before Ben says it — a live guardrail
  violation (link shown pre-utterance) AND it left `linkReminder` cues stranded
  before the drop. Moving the drop LATER is always guardrail-safe; moving it
  earlier is dangerous. Re-derive timings by grepping the caption file for the
  audience-prompt phrases ("in the chat", "say yes", "type in", "fired up") rather
  than reusing remembered timestamps.
