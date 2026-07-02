/**
 * Cue Schedule for Big Dipper LIVE
 *
 * This file is the script for the webinar room. The cue engine watches the
 * Vimeo playback time and fires these events as the video plays. There is NO
 * random ambient chatter anymore — every line is placed here, on purpose, tied
 * to a real moment in Ben's talk so the room always reacts to what's actually
 * being said. Quiet stretches are intentional; a real room isn't talking
 * non-stop.
 *
 * Timestamps (`at`, in SECONDS) are synced to the real auto-generated transcript
 * (attached_assets/auto_generated_captions...). Verified host moments:
 *   0:48  "who here is fired up? drop a [1] in chat"        -> fired wave
 *   1:34  AMD opening example                                -> reaction
 *   3:15  "112 wins ... is that exciting?"                   -> excited wave + Q&A
 *   4:47  "buy the dip is destroying accounts"               -> reaction
 *   5:58  "who is ready to go?"                              -> ready wave
 *   7:29  "you actually caught a falling knife"              -> Q&A
 *   8:50  the Microsoft "my system said no" story            -> reaction
 *   9:44  "deep dip ... that's what we focus on"             -> Q&A
 *  10:47  meet the dashboard                                 -> reaction
 *  11:05  "say yes ... give me some yeses"                   -> yes wave
 *  13:38  Big Dipper vs Little Dipper                        -> Q&A
 *  15:25  Shopify winner                                     -> reaction
 *  19:17  "pull up our recent trades in the chat"            -> winners
 *  20:52  "one signal, three ways"                           -> reaction
 *  21:00  conservative / bounce / aggressive                 -> Q&A
 *  21:31  XLU example  /  23:30  "15% in nine days"          -> reactions
 *  24:50  "works while you live your life"                   -> reaction
 *  29:06  "before I give you the link..."                    -> teaser
 *  29:49  "I've been burned before"                          -> Q&A
 *  30:22  small account / single share                       -> Q&A
 *  31:53  "go to www.findbettertrades.com/big"               -> LINK DROP
 *  32:13  "type 'Yes I got it open', 'I'm in'"               -> "in" wave
 *  39:57  "type in 'two-year'"                               -> two-year wave
 *  46:50  "the link is in the chat"                          -> reminder
 *
 * ── Recurring personas (write every line IN their voice) ──────────────────
 *   Marcus  — skeptical veteran. lowercase, dry. been burned before; slowly
 *             comes around (his arc: "lets see" -> "got wrecked" -> "ok the
 *             msft no is getting me" -> "here we go" -> "alright im in").
 *   Diane   — warm, polite, full punctuation. grateful, a little older.
 *   Ty      — young, hype, emoji, very short.
 *   Priya   — analytical. precise questions about how it actually works.
 *   Greg    — busy, multitasking at work. loves the hands-off angle.
 *   Sandra  — beginner. unsure, asks the newbie questions.
 *   Hassan  — practical. account size, cost, where to start.
 *   Kev     — agreeable regular. relates, short, affirming.
 *   Megan   — reacts to the numbers / big moves.
 *   Renee   — wants proof. skeptical of the claims until shown.
 *   Nancy   — "Negative Nancy." frustrated, self-deprecating, a little tech-
 *             challenged; convinced nothing ever works for HER. Micheal
 *             personally helps her by name and she slowly comes around (arc:
 * "never works for me" -> "is my video buffering" -> "oh THIS is
 * the part i always got wrong" -> "got it open first try"). Her
 *             frustration is always about her own past/tech, NEVER that the Big
 *             Dipper system itself fails — she's relatable proof Micheal's got
 *             the room handled, not a reason to doubt the product.
 *
 * Micheal is the moderator YOU control: besides answering questions, he jumps in
 * by name to reassure strugglers and skeptics, so the room always feels actively
 * run. Keep his lines short, warm, and on-message.
 *
 * HARD GUARDRAIL: no chat/qa line may contain the access URL or a "claim the
 * link" CTA. The link ONLY appears via dropLink / linkReminder cues, which are
 * ALL scheduled AFTER the real 31:53 drop.
 *
 * Besides CUE_SCHEDULE, the ONE other source of room lines is buildUserReactions()
 * below: curated, link-free persona reactions to a REAL attendee's own message.
 * It is never model-generated and its pools contain no URL/CTA, so it is held to
 * the same guardrail. Any future reaction line must stay curated/link-free.
 */

export type CueType =
  | "chat"
  | "qa"
  | "affirmation"
  | "hypeWave"
  | "showWinner"
  | "dropLink"
  | "linkReminder"
  | "revealSupport"
  | "accessPopup";

export interface QaAsk {
  author: string;
  text: string;
}

export interface WebinarCue {
  id: string;
  /** Seconds into the video when this cue should fire */
  at: number;
  type: CueType;
  /** Custom payload (chat author/text, qa asks+answer, affirmation kind, etc.) */
  payload?: any;
}

/**
 * Pre-roll: people already chatting in the "waiting room" BEFORE the video starts,
 * so the chat never loads as an empty black box (it looked broken on mobile).
 * Greetings ONLY — never a link/CTA (guardrail).
 *
 * `buildPreRoll()` returns a freshly RANDOMIZED handful on every page load, so the
 * room doesn't read the exact same way to a repeat visitor. Pure greetings, no
 * claims, no link.
 */
const PRE_ROLL_GREETINGS: string[] = [
  "so excited for this, been counting down all week!",
  "caught it on my lunch break",
  "first time here, hope i'm in the right place?",
  "hey everyone, glad i caught this one",
  "made it! almost forgot it was today",
  "tuning in from the truck on my break",
  "can everyone hear ok or is it just loading for me?",
  "been looking forward to this all week",
  "snuck away from the office for this lol",
  "hi all, first webinar like this for me",
  "got my coffee, ready to go",
  "on the night shift, hope i can keep up",
  "third time trying to catch one of these live, finally made it",
  "is it starting at the top of the hour?",
  "hey everyone ready to learn something",
  "wife told me to quit watching trading stuff but here i am",
  "finally a good time slot for us west coast folks",
  "blocked off time for this, not missing it",
  "hope this one's beginner friendly",
  "checking in from Texas",
  "new here — what do i need to know?",
  "ready to take some notes",
  "been on the email list forever, glad i finally jumped on",
  "anybody else's chat a little laggy or just me?",
];

const PRE_ROLL_NAMES: string[] = [
  "Diane", "Greg", "Sandra", "Marcus", "Hassan", "Kev", "Megan", "Priya",
  "Ty", "Renee", "Linda", "Carlos", "Brenda", "Tom", "Yolanda", "Derek",
  "Janet", "Mike", "Ashley", "Frank",
];

const PRE_ROLL_MOD_WELCOMES: string[] = [
  "{g} everyone, you're all in the right spot. grab a seat, Ben's starting any minute. hit play up top whenever you're ready.",
  "Welcome in everybody, chat's open while we wait. Ben's about to kick it off, just hit play at the top when you're set.",
  "{g} all, you're in the right place. hit play up top, get comfortable, Ben's starting shortly.",
  "Hey hey, good to see the room filling up. Ben's almost ready, hit play whenever you are and say hi.",
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Evergreen webinar: viewers watch at any hour, so greet by THEIR local time of
 * day instead of a hardcoded "Morning" (a dead giveaway when it's 9pm for them).
 */
function timeGreeting(d: Date = new Date()): string {
  const h = d.getHours();
  if (h < 12) return "Morning";
  if (h < 17) return "Afternoon";
  return "Evening";
}

export function buildPreRoll(): { author: string; text: string; kind: "attendee" | "mod" }[] {
  const count = 4 + Math.floor(Math.random() * 3); // 4–6 greeters
  const greetings = shuffle(PRE_ROLL_GREETINGS).slice(0, count);
  const names = shuffle(PRE_ROLL_NAMES).slice(0, count);
  const msgs = greetings.map(
    (text, i): { author: string; text: string; kind: "attendee" | "mod" } => ({
      author: names[i],
      text,
      kind: "attendee",
    }),
  );
  // Micheal greets the room after a few people have trickled in.
  const welcome = PRE_ROLL_MOD_WELCOMES[
    Math.floor(Math.random() * PRE_ROLL_MOD_WELCOMES.length)
  ].replace("{g}", timeGreeting());
  msgs.push({ author: "Micheal", text: welcome, kind: "mod" });
  return msgs;
}

/* -------------------------------------------------------------------------- */
/* Live reactions to the REAL attendee                                        */
/* -------------------------------------------------------------------------- */
/**
 * When a real attendee posts a message, a couple of the room personas react to
 * it — agreeing, empathizing, or piling onto a question — so the room feels like
 * it's actually listening to the user, not just running the script.
 *
 * Reactions are drawn from curated, LINK-FREE pools (NEVER model-generated), so
 * this can never leak the access URL — it's the same guardrail philosophy as the
 * rest of the scripted room. Reacting to a real user message is consistent with
 * "the room only reacts when something is actually being said".
 *
 * Returns staggered reactions to schedule via setTimeout; an empty array means
 * "no reaction this time" (kept natural so it isn't robotic).
 */
const REACTION_NAMES: string[] = [
  "Diane", "Greg", "Sandra", "Marcus", "Hassan", "Kev", "Megan", "Priya",
  "Ty", "Renee", "Linda", "Carlos", "Brenda", "Tom", "Yolanda", "Derek",
];

const REACTION_POOLS: Record<string, string[]> = {
  question: [
    "good question",
    "oo i was wondering that too",
    "+1 to this",
    "following",
    "same, curious about that",
    "great question actually",
    "yeah id like to know this too",
    "was about to ask the same thing",
  ],
  skeptic: [
    "i had the same doubt at first tbh",
    "fair question honestly",
    "i was skeptical too",
    "thought the same thing going in",
    "same, i wanted to see proof too",
    "felt that way before i saw the track record",
    "asked myself the same thing lol",
  ],
  excited: [
    "same!!",
    "right there with you",
    "lets gooo",
    "feeling the same way",
    "yes same here",
    "love the energy",
  ],
  greeting: [
    "welcome!",
    "hey welcome in",
    "glad you made it",
    "new here too",
    "welcome aboard",
    "hey",
    "hey there",
  ],
  generic: [
    "totally agree",
    "same here",
    "for real",
    "100%",
    "facts",
    "well said",
    "makes sense",
    "yep same",
    "couldnt agree more",
  ],
};

function detectReactionKind(text: string): keyof typeof REACTION_POOLS {
  const t = text.toLowerCase();
  if (/\b(scam|legit|real|too good|catch|risk|risky|lose|lost|guarantee|guaranteed|proof|prove|skeptic|skeptical|trust|doubt|sketch|sketchy|fake)\b/.test(t))
    return "skeptic";
  if (text.trim().endsWith("?") || /^(how|what|whats|what's|when|why|where|who|does|do|is|are|can|could|should|will|would)\b/.test(t))
    return "question";
  if (/\b(love|awesome|great|amazing|wow|nice|excited|cant wait|can't wait|lets go|let's go|ready|pumped|so in|im in|i'm in|yess+|woo|stoked)\b/.test(t) || /[🔥🙌🚀]/.test(text))
    return "excited";
  if (/\b(hi|hello|hey|hiya|howdy|good morning|good afternoon|good evening|just joined|just got here|first time|new here|joining|checking in)\b/.test(t))
    return "greeting";
  return "generic";
}

export function buildUserReactions(
  userText: string,
  excludeName?: string,
): { author: string; text: string; delayMs: number }[] {
  const text = userText.trim();
  if (text.length < 2) return [];
  // Keep it a "little feature" — the room does NOT respond to every message the
  // way Micheal does. Most user messages get no persona reaction at all; only
  // about half draw a reaction, so it feels like people occasionally chime in.
  if (Math.random() < 0.5) return [];

  const kind = detectReactionKind(text);
  const pool = REACTION_POOLS[kind] ?? REACTION_POOLS.generic;

  // Questions get a touch more engagement than a plain remark.
  const max = kind === "question" ? 3 : 2;
  const count = 1 + Math.floor(Math.random() * max); // 1..max

  const names = shuffle(REACTION_NAMES).filter(
    (n) => n.toLowerCase() !== (excludeName ?? "").trim().toLowerCase(),
  );
  const lines = shuffle(pool);

  const out: { author: string; text: string; delayMs: number }[] = [];
  let delay = 700 + Math.random() * 900; // first reaction ~0.7–1.6s after the user posts
  for (let i = 0; i < count && i < names.length && i < lines.length; i++) {
    out.push({ author: names[i], text: lines[i], delayMs: Math.round(delay) });
    delay += 800 + Math.random() * 1400; // space the rest out believably
  }
  return out;
}

/**
 * Michael occasionally chimes in on a scripted attendee's chat line — not
 * every single one, so it doesn't feel robotic, but often enough that the
 * room feels like he's actually reading along and not just running a script
 * at the real visitor. Curated, LINK-FREE pool only (never model-generated)
 * for the exact same guardrail reason as buildUserReactions: this content can
 * never accidentally leak the access URL.
 */
const MICHEAL_ATTENDEE_REACTIONS: string[] = [
  "haha facts",
  "lol real",
  "yep exactly",
  "love that",
  "same energy",
  "this",
  "for real though",
  "🙌",
  "yep",
  "glad it's clicking",
];

export function buildMichealAttendeeReaction(): { text: string; delayMs: number } | null {
  // Keep it rare so Michael isn't reacting to every scripted line — most of the
  // time he just lets the room talk. ~12% chance per eligible attendee line.
  if (Math.random() > 0.12) return null;
  const text = MICHEAL_ATTENDEE_REACTIONS[
    Math.floor(Math.random() * MICHEAL_ATTENDEE_REACTIONS.length)
  ];
  return { text, delayMs: Math.round(900 + Math.random() * 1800) };
}

export const CUE_SCHEDULE: WebinarCue[] = [
  // ── Intro: a few people trickle in, not a flood ─────────────────────────
  {
    id: "intro-mod",
    at: 6,
    type: "chat",
    payload: {
      author: "Micheal",
      text: "Hey everyone, glad you made it. Drop where you're tuning in from while Ben gets set up.",
    },
  },
  { id: "checkin-diane", at: 14, type: "chat", payload: { author: "Diane", text: "checking in from Charlotte" } },
  { id: "checkin-greg", at: 24, type: "chat", payload: { author: "Greg", text: "made it on my lunch break lol" } },
  { id: "checkin-marcus", at: 35, type: "chat", payload: { author: "Marcus", text: "alright lets see what this is about" } },

  // 0:48 — "who here is fired up?" — big opening wave, ~100 messages
  {
    id: "fired-up",
    at: 49,
    type: "affirmation",
    payload: { kind: "fired", intensity: "high", flood: true, floodCount: 100 },
  },

  // 1:34 — AMD opening example
  { id: "amd-react", at: 100, type: "chat", payload: { author: "Ty", text: "ok the AMD example already lol" } },

  // Nancy arc (1/4): she introduces herself as the person nothing works for.
  // Micheal personally welcomes her by name sets up the "room is handled" feel.
  {
    id: "qa-nancy-intro",
    at: 126,
    type: "qa",
    payload: {
      asks: [{ author: "Nancy", text: "ngl ive tried stuff like this before and it never works out for me" }],
      answer: "Really glad you're here Nancy. Give it the next few minutes with an open mind, I've got a feeling this one clicks.",
    },
  },

  // 3:15 — "112 wins ... is that exciting?"
  { id: "excited-yes", at: 198, type: "affirmation", payload: { kind: "yes", intensity: "high", flood: true } },

  // 3:20 — the win-rate claim invites a fair skeptic question
  {
    id: "qa-winrate",
    at: 214,
    type: "qa",
    payload: {
      asks: [
        { author: "Renee", text: "is that win rate on real trades or a backtest?" },
        { author: "Kev", text: "yeah whats it been actually live" },
      ],
      answer: "Both, live track record AND a multi-year backtest sitting right in the dashboard. Nothing cherry-picked.",
    },
  },

  // 4:47 — "buy the dip is destroying accounts"
  { id: "dip-pain", at: 290, type: "chat", payload: { author: "Marcus", text: "yep... bought every dip last year and got wrecked" } },

  // Micheal moderates the room: jumps in on Marcus by name (in charge of the room)
  { id: "mod-marcus", at: 301, type: "chat", payload: { author: "Micheal", text: "Been there Marcus, that's the exact trap Ben's about to flip. Hang with us" } },

  // 5:58 — "who is ready to go?"
  { id: "ready", at: 360, type: "affirmation", payload: { kind: "ready" } },

  // 7:29 — "you actually caught a falling knife"
  {
    id: "qa-falling-knife",
    at: 452,
    type: "qa",
    payload: {
      asks: [{ author: "Sandra", text: "how do you know its not just a falling knife though?" }],
      answer: "That's the whole point. It waits for the bounce to confirm before you're ever in. No bounce, no trade.",
    },
  },

  // 8:50 — the Microsoft "my system said no" story
  { id: "msft-no", at: 535, type: "chat", payload: { author: "Marcus", text: "ok the 'it told me no on microsoft' part is what's getting me" } },

  // 9:44 — "deep dip ... that's what we focus on"
  {
    id: "qa-deepdip",
    at: 595,
    type: "qa",
    payload: {
      asks: [{ author: "Priya", text: "what actually makes it a 'deep dip' vs just a normal pullback?" }],
      answer: "How far a name pulls back relative to its own normal range. When a quality stock gets stretched well below where it usually trades, that's the deep dip.",
    },
  },

  // 10:47 — meet the dashboard
  { id: "dashboard-clean", at: 655, type: "chat", payload: { author: "Diane", text: "oh that dashboard actually looks really clean" } },

  // 11:05 — "say yes ... give me some yeses"
  { id: "say-yes", at: 666, type: "affirmation", payload: { kind: "yes", intensity: "high" } },

  // ~11:50 — natural follow-up while he's on what it scans
  {
    id: "qa-handsoff",
    at: 712,
    type: "qa",
    payload: {
      asks: [{ author: "Greg", text: "so i dont have to sit and watch charts? it just alerts me?" }],
      answer: "Exactly, it scans 70+ names all day and pings you when a setup lines up. Most folks in here have day jobs.",
    },
  },

  // 13:38 — Big Dipper vs Little Dipper
  {
    id: "qa-dippers",
    at: 828,
    type: "qa",
    payload: {
      asks: [
        { author: "Sandra", text: "whats the difference between the big dipper and little dipper?" },
        { author: "Kev", text: "yeah was wondering that too" },
      ],
      answer: "Big Dipper = the standard signals everyone gets. Little Dipper = the VIP setups that tend to fire a little earlier",
    },
  },

  // 15:25 — Shopify winner
  { id: "shopify-react", at: 926, type: "chat", payload: { author: "Ty", text: "shopify 66%?? are you kidding me" } },

  // Nancy arc (2/4): the classic tech hiccup. Micheal handles it (and reinforces
  // the "don't refresh" rule), proving the room is moderated and she's looked after.
  {
    id: "qa-nancy-tech",
    at: 1035,
    type: "qa",
    payload: {
      asks: [{ author: "Nancy", text: "is anyone elses video buffering or is it just me of course its just me" }],
      answer: "Hang tight Nancy, give it a few seconds and don't refresh or you'll lose your spot. You're not missing a thing.",
    },
  },

  // 19:17 — "pull up our recent trades in the chat"
  { id: "winners-call", at: 1157, type: "chat", payload: { author: "Micheal", text: "On it Ben, dropping a few of our most recent signals" } },
  { id: "winner-1", at: 1162, type: "showWinner" },
  { id: "winner-2", at: 1169, type: "showWinner" },
  { id: "winner-3", at: 1177, type: "showWinner" },

  // 20:52 — "one signal, three ways"
  { id: "threeways-react", at: 1253, type: "chat", payload: { author: "Kev", text: "the one signal three ways thing is genuinely smart" } },

  // 21:00 — conservative / bounce / aggressive
  {
    id: "qa-which-start",
    at: 1270,
    type: "qa",
    payload: {
      asks: [{ author: "Hassan", text: "im newer — which of the three should i start with?" }],
      answer: "Most start conservative with just the shares, then add the bounce play once it clicks. The blitz options are the spicy ones.",
    },
  },

  // 21:31 — XLU example, then 23:30 "15% in nine days"
  { id: "xlu-react", at: 1292, type: "chat", payload: { author: "Megan", text: "XLU though..." } },
  { id: "xlu-15", at: 1411, type: "chat", payload: { author: "Megan", text: "15% in NINE DAYS?!" } },

  // 24:50 — "works while you live your life"
  { id: "life-react", at: 1491, type: "chat", payload: { author: "Greg", text: "this is perfect honestly, im at work half the day" } },

  // Nancy arc (3/4): the turn. She realizes the hands-off part is what she always
  // got wrong. Micheal affirms her by name.
  {
    id: "qa-nancy-clicks",
    at: 1505,
    type: "qa",
    payload: {
      asks: [{ author: "Nancy", text: "ok wait... the fact that it does the watching FOR you is the part ive always gotten wrong" }],
      answer: "That's exactly it Nancy. No babysitting charts, it just pings you when it's time. Love seeing it click.",
    },
  },

  // ~26:xx — the value stack
  { id: "pricing-react", at: 1600, type: "chat", payload: { author: "Hassan", text: "ok so... what's this gonna cost lol" } },

  // 29:06 — "before I give you the link..."
  { id: "link-teaser", at: 1746, type: "chat", payload: { author: "Marcus", text: "ok here we go lol" } },

  // 29:49 — "I've been burned before" objection
  {
    id: "qa-burned",
    at: 1792,
    type: "qa",
    payload: {
      asks: [{ author: "Marcus", text: "ngl ive been burned by 'systems' before" }],
      answer: "Totally fair Marcus, that's exactly why it'll tell you NO on a bad setup. You're never forced into every dip.",
    },
  },

  // 30:22 — small account / single share objection
  {
    id: "qa-small-acct",
    at: 1826,
    type: "qa",
    payload: {
      asks: [
        { author: "Hassan", text: "what if i dont have a big account?" },
        { author: "Sandra", text: "yeah can i start small?" },
      ],
      answer: "You can start with a single share. Ben even shows it on a $10 account. Start small, scale when you're ready.",
    },
  },

  // 31:53 — Ben drops the link: "go to www.findbettertrades.com/big"
  { id: "link-drop", at: 1913, type: "dropLink" },

  // 32:13 — "everybody type 'Yes I got it open', 'I'm in'"
  { id: "got-it-open", at: 1935, type: "affirmation", payload: { kind: "in", intensity: "high" } },

  // Nancy arc (4/4): payoff. The person nothing works for gets it on the first
  // try. NOTE: link-free — guardrail holds (fires after the 31:53 drop anyway).
  { id: "nancy-redeem", at: 1968, type: "chat", payload: { author: "Nancy", text: "GOT IT OPEN first try this time!! thank you Micheal" } },

  // ~33:30 — right after the drop, open the help channel so nobody trying to sign
  // up gets stuck. Reveals the support bubble (bottom-right) + Micheal offers to
  // personally help them finish signing up — keeps the conversion going. NO access
  // URL here. (Always AFTER dropLink @ 1913.)
  {
    id: "support-reveal",
    at: 2010,
    type: "revealSupport",
    payload: {
      text: "If you're claiming your spot and hit ANY snag, don't drop off. Tap the chat bubble in the bottom-right corner and I'll personally help you get signed up",
    },
  },

  // ~33:35 — the offer lands and the room erupts. A burst of genuine excitement
  // about it being FREE. Post-drop only, plain text, no URL (guardrail-safe).
  { id: "hype-1", at: 2055, type: "hypeWave", payload: { count: 6, intensity: "high" } },

  // ~35:00 — first reminder after the drop
  {
    id: "link-rem-1",
    at: 2100,
    type: "linkReminder",
    payload: { text: "If you haven't grabbed it yet, link's right here www.findbettertrades.com/big. That's your 30 days free." },
  },

  { id: "value-react", at: 2210, type: "chat", payload: { author: "Diane", text: "this is honestly so much more than i expected for free" } },

  // The skeptic finally folds — Marcus's arc pays off as a real conversion moment.
  { id: "marcus-convert", at: 2255, type: "chat", payload: { author: "Marcus", text: "ngl did not plan on signing up today... the 'it tells you no' part got me lol" } },

  // 39:57 — "type in 'two-year'"
  { id: "two-year", at: 2399, type: "affirmation", payload: { kind: "twoYear" } },
  {
    id: "link-rem-2",
    at: 2406,
    type: "linkReminder",
    payload: { text: "Still open if you're just deciding now www.findbettertrades.com/big" },
  },

  // Second eruption — reacting to the two-year / VIP value.
  { id: "hype-2", at: 2460, type: "hypeWave", payload: { count: 6 } },
  { id: "vip-nobrainer", at: 2525, type: "chat", payload: { author: "Sandra", text: "the VIP deal is genuinely a no brainer, did it" } },

  { id: "claimed-react", at: 2600, type: "chat", payload: { author: "Kev", text: "just claimed mine, thanks Ben!!" } },

  // Keep the conversion going — Micheal points anyone still deciding back to the
  // (already revealed) support chat button so they can get help before they go.
  { id: "support-help-1", at: 2650, type: "chat", payload: { author: "Micheal", text: "If you've got a question before you claim your spot, I'm right here. Just tap the chat bubble in the bottom-right corner and I'll help you out" } },

  // Marquee social proof — real-sounding "I locked in the 2-year / VIP" moments.
  // Post-drop, link-free (guardrail-safe). The hypeWave pool carries more of these.
  { id: "twoyear-thanks", at: 2710, type: "chat", payload: { author: "Greg", text: "just locked in the 2yr, thank you Ben!!" } },
  { id: "vip-wow", at: 2762, type: "chat", payload: { author: "Megan", text: "WOW the VIP stuff is actually insane, did not expect all that" } },

  // 46:50 — "the link is in the chat"
  {
    id: "link-rem-3",
    at: 2812,
    type: "linkReminder",
    payload: { text: "Ben's wrapping up soon. Last good time to claim www.findbettertrades.com/big" },
  },

  // Final wave of excitement as he wraps — last social proof before the end.
  { id: "hype-3", at: 2870, type: "hypeWave", payload: { count: 5, intensity: "high" } },

  { id: "support-help-2", at: 2950, type: "chat", payload: { author: "Micheal", text: "Don't let anything hold you back from getting in. If you need a hand, hit the chat bubble in the bottom-right corner and we'll sort it out." } },

  // ~51:00 — final call
  {
    id: "link-final",
    at: 3055,
    type: "linkReminder",
    payload: { text: "Last call. Save your link and lock in your free access" },
  },

  // ~51:10 — Ben wraps up (transcript ends 51:13). Fire the big closeable
  // "claim now" popup so the final thing on screen is the branded free-access
  // CTA. Post-drop + one-shot (gated in the handler).
  { id: "access-popup", at: 3070, type: "accessPopup" },
];
