/**
 * Cue Schedule for Big Dipper LIVE
 * This file is the script for the webinar room. The cue engine watches the
 * Vimeo playback time and fires these events as the video plays.
 *
 * Timestamps below are synced to the real auto-generated transcript
 * (attached_assets/auto_generated_captions...ttml). `at` is SECONDS into video.
 *
 * Quick reference of the host (Ben) moments these are tied to:
 *   0:48  "who here is fired up? drop a live chat"        -> fired-up wave
 *   1:34  AMD April 2025 example (+5% / +16% option)      -> reaction
 *   2:56  76.7% win rate, 112 wins ... "is that exciting?"-> yes wave
 *   3:19  "who is ready to go?"                            -> (folded into yes)
 *   9:31  "give me a 1 in the chat if you've done that"    -> "1" wave
 *   9:40  "say yes if that makes sense"                    -> yes wave
 *  16:54  "could we drop our most recent trades in chat?"  -> recent winners
 *  19:15  "drop a yes if that's exciting"                  -> yes wave
 *  20:21  XLU +15% in 9 days example                       -> reaction
 *  23:40  "say yes ... give me some yeses"                 -> big yes wave
 *  27:54  "before I give you the link..."                  -> teaser
 *  28:22  "go to www.findbettertrades.com/big right now"   -> LINK DROP
 *  28:34  "put a one if you see the free 30-day access"    -> "1" wave
 *  31:59  "go to the link right now if you haven't"        -> link reminder
 *  40:01  "let us know in the chat if you're getting in"   -> "in" wave + link
 *  48:47  "everybody type I'm in if you're in"             -> big "in" wave
 *  50:52  "save that link, jump in"                        -> final link reminder
 */

export type CueType = "chat" | "affirmation" | "showWinner" | "dropLink" | "linkReminder";

export interface WebinarCue {
  id: string;
  /** Seconds into the video when this cue should fire */
  at: number;
  type: CueType;
  /** Custom payload (e.g. chat author/text, affirmation kind, reminder text) */
  payload?: any;
}

export const CUE_SCHEDULE: WebinarCue[] = [
  // ── Intro ──────────────────────────────────────────────────────────────
  {
    id: "intro-mod",
    at: 5,
    type: "chat",
    payload: { author: "Michael", text: "Welcome in everyone! 🎉 Ben's getting started — drop your name and where you're tuning in from!" },
  },

  // 0:48 — "who here is fired up? drop a live chat" (Ben reads these names ~1:02)
  {
    id: "fired-up",
    at: 49,
    type: "affirmation",
    payload: { kind: "fired", names: ["Jonathan", "Timothy", "Casey", "James", "Sarah", "Mike P.", "Derek"], intensity: "high" },
  },

  // 1:34 — AMD April 2025 example
  {
    id: "amd-react",
    at: 102,
    type: "chat",
    payload: { author: "TraderTom", text: "that AMD call was nuts 🤯" },
  },

  // 2:56–3:19 — 112 wins / "is that exciting? who's ready?"
  {
    id: "wins-yes",
    at: 198,
    type: "affirmation",
    payload: { kind: "yes", intensity: "high" },
  },

  // 9:31 — "give me a 1 if you've done that before"
  { id: "one-1", at: 571, type: "affirmation", payload: { kind: "one" } },
  // 9:40 — "say yes if that makes sense"
  { id: "yes-1", at: 581, type: "affirmation", payload: { kind: "yes" } },

  // 16:54 — "could we drop some of our most recent trades in the chat?"
  {
    id: "winners-call",
    at: 1012,
    type: "chat",
    payload: { author: "Michael", text: "On it Ben — dropping our most recent signals now 👇" },
  },
  { id: "winner-1", at: 1016, type: "showWinner" },
  { id: "winner-2", at: 1022, type: "showWinner" },
  { id: "winner-3", at: 1030, type: "showWinner" },

  // 19:15 — "drop a yes if that's exciting"
  { id: "yes-2", at: 1155, type: "affirmation", payload: { kind: "yes" } },

  // 20:21 — XLU +15% in 9 days
  {
    id: "xlu-react",
    at: 1227,
    type: "chat",
    payload: { author: "Megan", text: "XLU 15% in 9 days?! 🔥" },
  },

  // 23:40 — "say yes ... give me some yeses"
  { id: "yes-3", at: 1420, type: "affirmation", payload: { kind: "yes", intensity: "high" } },

  // 27:54 — "before I give you the link..."
  {
    id: "link-teaser",
    at: 1674,
    type: "chat",
    payload: { author: "Jonathan", text: "here it comes 👀" },
  },

  // 28:22 — Ben drops the link: "go to www.findbettertrades.com/big right now"
  { id: "link-drop", at: 1702, type: "dropLink" },

  // 28:34 — "put a one if you see the free 30-day access on screen"
  { id: "see-it-one", at: 1714, type: "affirmation", payload: { kind: "one" } },

  // ~29:30 — high-intent reminder right after the drop
  {
    id: "link-rem-1",
    at: 1770,
    type: "linkReminder",
    payload: { text: "Link's live 👉 www.findbettertrades.com/big — grab your 30 days FREE!" },
  },

  // 31:59 — "go to the link right now if you haven't already"
  {
    id: "link-rem-2",
    at: 1919,
    type: "linkReminder",
    payload: { text: "Ben said it — if you haven't claimed yet, do it now 👇" },
  },

  // 40:01 — "let us know in the chat if you're getting in"
  { id: "getting-in", at: 2401, type: "affirmation", payload: { kind: "in" } },
  {
    id: "link-rem-3",
    at: 2407,
    type: "linkReminder",
    payload: { text: "So many of you jumping in! Link's still open 👉 www.findbettertrades.com/big" },
  },

  // 48:47 — "everybody type I'm in if you're in"
  { id: "im-in", at: 2927, type: "affirmation", payload: { kind: "in", intensity: "high" } },

  // 50:52 — "save that link, jump in"
  {
    id: "link-final",
    at: 3052,
    type: "linkReminder",
    payload: { text: "Last call — save your link and lock in your free access 👇" },
  },
];
