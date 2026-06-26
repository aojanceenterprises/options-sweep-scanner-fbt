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
const CHATTER_LINES = [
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
  "love that chart",
  "yep seeing that too",
  "agreed",
  "100%",
  "wow",
  "gotta write this down",
  "spot on",
  "this happened to me last week lol",
  "so the dip is the main signal?",
  "how many tickers does it watch?",
  "is this ok for smaller accounts?",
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
