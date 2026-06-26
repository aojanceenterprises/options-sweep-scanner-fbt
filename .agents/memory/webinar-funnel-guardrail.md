---
name: Webinar funnel access-link guardrail
description: How the /freeaccess evergreen webinar enforces "never reveal the access link before the host drops it" across model, backend, and client.
---

# Webinar funnel (`/freeaccess`) access-link guardrail

The "Big Dipper LIVE" funnel must NEVER show the access URL
(`https://www.findbettertrades.com/big`) in the UI until the scripted host cue
("dropLink") fires. This is a hard product rule, enforced in depth:

1. **Model never knows it.** `artifacts/api-server/src/lib/webinar-bot.ts` never
   puts the real URL in the Gemini prompt and instructs the moderator "Michael"
   to refuse to share/guess any link.
2. **Backend strips URLs.** `stripLinks()` removes any URL-like output the model
   emits; `safeLinkRedirect()` swaps unsafe link attempts for scripted copy. The
   client-supplied `linkDropped` flag can't leak the URL because the server
   doesn't know it either.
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
- Client-side ambient chat pools are ALSO guardrail surfaces: the attendee pool
  (`use-ambient-chatter.ts`) and the periodic moderator-presence pool
  (`use-moderator-chatter.ts`, Michael reacting/answering the room on a timer,
  independent of real user messages) must never contain the URL or a "claim the
  link" CTA. They emit plain-text `addMessage` only — never `variant:"link"`/`href`.
  Audit any newly added chat line for URL/CTA text before shipping.
- The ONE exception is the `variant:"link"` chat message (clickable amber CTA in
  `chat-message.tsx`, rendered only when `variant==="link" && href`). Its `href`
  is set to `ACCESS_URL` ONLY inside the `dropLink` case of webinar-room.tsx (the
  initial drop + Michael's periodic re-post "spam"), so it can never appear
  pre-drop. Never set `href`/`variant:"link"` from any cue that runs before drop.
- If you ever need the link truly absent from the client until drop, fetch it
  from the backend at drop time instead of baking the constant.

## Cue engine

- `src/hooks/use-cue-engine.ts` is purely playback-time driven: it fires any cue
  whose `at` ≤ current Vimeo `videoTime`, once each (`firedCues` Set). Scrubbing
  forward past the drop time will reveal the CTA — acceptable for evergreen, but
  if "must watch to unlock" is ever required, disable Vimeo seeking or track real
  elapsed watch time instead of raw `videoTime`.
- Winners shown in the `showWinner` cue come from real API data
  (`useListSignals({status:'won'})`). Never fabricate winner numbers — the
  no-data fallback is a generic, number-free line.
