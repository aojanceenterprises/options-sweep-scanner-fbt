import { useEffect, useRef } from "react";
import { ChatMessageData } from "../lib/chat-types";

const ATTENDEE_NAMES = [
  "Jonathan", "Timothy", "Casey", "James", "Sarah", "Michael P.", "David", 
  "Alex_99", "TraderTom", "Chris", "Kevin", "Robert", "Jason", "Daniel", 
  "Mark", "Paul", "Steven", "Andrew"
];

const CHATTER_LINES = [
  "this is pretty cool Ben",
  "first time here, excited",
  "let's gooo",
  "makes sense",
  "thank you Ben",
  "ready to learn",
  "I've been waiting for this",
  "audio is good",
  "checking in from NY",
  "Texas in the house",
  "love that chart",
  "definitely seeing that",
  "agreed",
  "100%",
  "wow",
  "need to write this down",
  "spot on",
  "happened to me last week"
];

export function useAmbientChatter(
  isPlaying: boolean,
  onMessage: (msg: Omit<ChatMessageData, "id" | "timestamp">) => void
) {
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    const scheduleNext = () => {
      // Random interval between 6 and 18 seconds
      const delay = Math.floor(Math.random() * 12000) + 6000;
      
      timerRef.current = setTimeout(() => {
        const name = ATTENDEE_NAMES[Math.floor(Math.random() * ATTENDEE_NAMES.length)];
        const line = CHATTER_LINES[Math.floor(Math.random() * CHATTER_LINES.length)];
        
        onMessage({
          author: name,
          kind: "attendee",
          text: line,
        });
        
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPlaying, onMessage]);
}