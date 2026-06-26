import { useEffect, useRef } from "react";
import { ChatMessageData } from "../lib/chat-types";

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

// Michael is the moderator. These ambient lines make him feel present throughout
// the session — reacting to the room and answering the kinds of questions
// attendees are typing, NOT just replying when a real user sends a message.
//
// HARD GUARDRAIL: none of these may contain the access URL or a clickable
// "claim the link" CTA. The link only appears via the scripted dropLink /
// linkReminder cues (after Ben drops it). These stay link-free and are written
// to be evergreen, so they're safe to fire at any point in the webinar.
const MICHAEL_LINES = [
  // ── welcoming / energy ──
  "Love the energy in here 🔥 keep it coming!",
  "Reading every message — keep the questions coming 🙌",
  "Great crowd today. Ben, they're loving this 😄",
  "For everyone just joining, you're in the right place 👋",
  "So many fired up in here today 🔥",
  "Welcome from everywhere — love seeing all the check-ins 🌎",

  // ── answering the common questions attendees ask ──
  "Good question on account size — you can literally start with a single share.",
  "A few asking how many tickers: it scans 70+ of the market's best names, every day.",
  "For the newer folks — if you can read a gauge, you can run this.",
  "Yep, these are buy-only alerts, so there's no guessing which way to go.",
  "Asking about sectors? AI, semis, space, quantum, retail, EV and more 👍",
  "The Little Dipper is the VIP setup — Ben will touch on it 😉",
  "Blitz plays are the aggressive options side — higher risk, higher reward 🚀",
  "One signal, three ways to trade it — your risk, your call.",

  // ── reinforcing Ben's points / building trust ──
  "That deep dip → confirmed rip combo is the whole edge.",
  "Everything Ben's showing is from our real track record — nothing cherry-picked.",
  "The big difference here: it waits for the rip to confirm before you ever enter.",
  "That 'my system said no to Microsoft' part is exactly why I trust it.",
  "The dip meter makes this so easy to read — no dip all the way to deep dip.",
  "Set it and walk away — the dashboard does the watching for you.",
  "Trade the dip, ride the rip — that's the whole game 🏄",

  // ── nudges to stay ──
  "Keep an eye on the chat, we'll drop some recent signals in here 👀",
  "Stick around to the end — you do NOT want to miss what's coming 👀",
  "Keep 'em coming, I'm answering as fast as I can ⌨️",
];

/**
 * Periodically posts a moderator (Michael) message so he feels present in the
 * room throughout the webinar — independent of the scripted cues and of real
 * user messages. Slower, calmer cadence than the attendee ambient chatter so
 * Michael reads as a moderator dipping in, not spamming.
 */
export function useModeratorChatter(
  isPlaying: boolean,
  onMessage: (msg: Omit<ChatMessageData, "id" | "timestamp">) => void,
) {
  const timers = useRef<NodeJS.Timeout[]>([]);
  const lastRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      return;
    }

    let count = 0;

    const push = () => {
      // Avoid repeating the same line back-to-back (Michael's lines are noticed).
      let line = pick(MICHAEL_LINES);
      if (MICHAEL_LINES.length > 1) {
        while (line === lastRef.current) line = pick(MICHAEL_LINES);
      }
      lastRef.current = line;
      onMessage({ author: "Michael", kind: "mod", text: line });
    };

    const scheduleNext = () => {
      // Let the scripted intro breathe before Michael's first ambient reaction,
      // then settle into a relaxed ~45–75s cadence.
      const delay =
        count === 0
          ? Math.floor(Math.random() * 15000) + 30000 // 30–45s before first
          : Math.floor(Math.random() * 30000) + 45000; // 45–75s thereafter

      const t = setTimeout(() => {
        count++;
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
