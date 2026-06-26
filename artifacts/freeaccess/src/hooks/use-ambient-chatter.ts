import { useEffect, useRef } from "react";
import { ChatMessageData } from "../lib/chat-types";

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

const ATTENDEE_NAMES = [
  "Jonathan", "Tim", "Casey", "James", "Sarah", "Michael P.", "Dave",
  "Alex_99", "TraderTom", "Chris", "Kevin", "Robert", "Jason", "Daniel",
  "Mark", "Paul", "Steven", "Andrew", "Megan", "Lauren", "Nick", "Brandon",
  "Tony", "Rachel", "Greg", "Hassan", "Priya", "Marcus", "Linda", "Carlos",
  "Derek", "Sam", "Jen", "Will", "Omar", "Brian_T",
];

// Natural, varied lines — casual capitalization, light typos, real reactions,
// genuine questions and location check-ins. Keeps the room feeling human.
//
// Many of these echo Ben's actual talking points from the webinar (dip + rip,
// falling knife, deep dip, V-shape recovery, the system saying "no" to MSFT,
// blitz options, set-and-walk-away, etc.) so the room feels like it's really
// reacting to what he's saying. HARD GUARDRAIL: no line may contain the access
// URL or a "claim the link" CTA — that only appears after the scripted drop.
const CHATTER_LINES = [
  // ── generic room vibe / check-ins ──
  "this is great so far",
  "first time here, excited",
  "lets goooo",
  "makes sense",
  "thanks Ben",
  "ready to learn",
  "been waiting for this one",
  "audio + video good here",
  "checking in from NY",
  "Texas in the house",
  "Florida here 👋",
  "Ohio checking in",
  "tuning in from Cali 🌴",
  "Chicago here",
  "love that chart",
  "yep seeing that too",
  "agreed",
  "100%",
  "wow",
  "gotta write this down",
  "spot on",
  "this happened to me last week lol",
  "taking notes 📝",
  "ok that makes a lot more sense now",
  "missed the start, what did i miss",
  "will there be a replay?",
  "ben youre killing it",
  "way clearer than other stuff ive seen",
  "brb grabbing coffee, keep going",
  "👀",
  "🔥🔥",
  "interesting",
  "never thought about it like that",
  "following along",
  "this is exactly what i needed",

  // ── dip + rip / the core concept ──
  "dip AND a rip, i like that",
  "so we wait for the rip to confirm? smart",
  "ahh the dip says cheap, the rip says its done being cheap",
  "trade the dip, ride the rip 🏄",
  "the V-shape recovery thing makes so much sense",
  "cheap + confirmed = the snapback, got it",
  "quality stock + deep dip + confirmed rip ✅",
  "so the dip is the main signal?",

  // ── falling knife / buy-the-dip pain ──
  "the falling knife part hit home 😅",
  "ive caught wayyy too many falling knives lol",
  "i always bought the dip too early",
  "yeah buy the dip wrecked me last year",
  "this is the piece i was always missing",

  // ── the dip meter / no-dip→deep-dip ──
  "deep dip not the small dip, got it",
  "the dip meter is so clean",
  "no dip all the way to deep dip, love that gauge",
  "locked and loaded 😎",

  // ── track record / win rate ──
  "76% win rate is wild",
  "112 wins?? lets go",
  "82% on the backtest is crazy",
  "real track record, no cherry picking, respect",
  "the receipts are right there 🙌",

  // ── the system says NO / standards ──
  "love that it tells you NO when its not a good setup",
  "the Microsoft 'no' example was 👌",
  "a system that says no is one you can trust 💯",

  // ── only buys / hands-off ──
  "so its only buy alerts? even better",
  "no staring at charts all day, sign me up",
  "set it and walk away is the dream",
  "love that it works while im at my day job",

  // ── examples / blitz ──
  "that AMD move was nuts",
  "blitz options 191%?! 🤯",
  "the MU same-day play was insane",
  "AAPU trade looked beautiful",
  "the standard option ran 16% on AMD nice",
  "if it dies we watch, if it revives we strike 🎯",

  // ── big vs little dipper / tiers ──
  "Little Dipper VIP sounds 🔥",
  "whats the difference between big and little dipper?",
  "Apex tier sounds elite",
  "the strong bar confirmation makes sense",

  // ── genuine questions (Michael can answer these) ──
  "how many tickers does it watch?",
  "is this ok for smaller accounts?",
  "can i really start with one share?",
  "what sectors does it scan?",
  "does it cover semis? thats what i trade",
  "how short dated are the blitz options?",
  "is the little dipper in the free access?",
  "no credit card needed? for real?",
  "what happens after the 30 days?",

  // ── value / pricing reaction ──
  "30 days free is generous",
  "this beats the $100/mo scanners for sure",
  "one signal three ways, love the flexibility",
  "chart nerd here too lol",
];

export function useAmbientChatter(
  isPlaying: boolean,
  onMessage: (msg: Omit<ChatMessageData, "id" | "timestamp">) => void,
) {
  const timers = useRef<NodeJS.Timeout[]>([]);

  useEffect(() => {
    if (!isPlaying) {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      return;
    }

    let firstFired = false;

    const push = () => {
      onMessage({ author: pick(ATTENDEE_NAMES), kind: "attendee", text: pick(CHATTER_LINES) });

      // ~25% of the time a second person jumps in right after — feels like a real room
      if (Math.random() < 0.25) {
        const t = setTimeout(() => {
          onMessage({ author: pick(ATTENDEE_NAMES), kind: "attendee", text: pick(CHATTER_LINES) });
        }, Math.random() * 1800 + 800);
        timers.current.push(t);
      }
    };

    const scheduleNext = () => {
      // Calm at the very start (let the scripted intro breathe), then settle
      // into a livelier, slightly irregular rhythm.
      const delay = firstFired
        ? Math.floor(Math.random() * 8000) + 5000 // 5–13s
        : Math.floor(Math.random() * 6000) + 10000; // 10–16s before the first ambient line

      const t = setTimeout(() => {
        firstFired = true;
        push();
        scheduleNext();
      }, delay);
      timers.current.push(t);
    };

    scheduleNext();

    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [isPlaying, onMessage]);
}
