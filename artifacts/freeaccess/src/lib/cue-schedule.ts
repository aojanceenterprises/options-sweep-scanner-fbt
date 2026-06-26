/**
 * Cue Schedule for Big Dipper LIVE
 * This file acts as the script for the webinar room. 
 * The cue engine watches the video time and fires these events as it plays.
 * 
 * Edit this file to add real timestamps from the transcript later.
 */

export type CueType = "chat" | "affirmation" | "dropLink" | "showWinner";

export interface WebinarCue {
  id: string;
  /** Seconds into the video when this cue should fire */
  at: number; 
  type: CueType;
  /** Custom payload for the event (e.g. text to display, author name) */
  payload?: any; 
}

export const CUE_SCHEDULE: WebinarCue[] = [
  { 
    id: "c-start-1", 
    at: 2, 
    type: "chat", 
    payload: { author: "Michael", text: "Welcome everyone! We're just letting people file in, Ben will kick off shortly." } 
  },
  { 
    id: "c-start-2", 
    at: 8, 
    type: "chat", 
    payload: { author: "Ben", text: "Great to have you all here. Grab a notepad, we have a lot to cover." } 
  },
  { 
    id: "c-access-q", 
    at: 11, 
    type: "chat", 
    payload: { author: "Jonathan", text: "quick question - when do we actually get the free access?" } 
  },
  { 
    id: "c-access-a", 
    at: 16, 
    type: "chat", 
    payload: { author: "Michael", text: "Great question Jonathan! Just stick around and Ben will share exactly how to get your free access. It's coming, I promise - you're in the right place." } 
  },
  { 
    id: "c-affirm-1", 
    at: 20, 
    type: "affirmation" 
    // This triggers a wave of simulated attendees saying "I'm ready", "let's go", etc.
  },
  { 
    id: "c-winner-1", 
    at: 30, 
    type: "showWinner" 
    // Moderator posts a recent real winning signal from the API
  },
  { 
    id: "c-chat-3", 
    at: 45, 
    type: "chat", 
    payload: { author: "Ben", text: "The setups we're seeing right now are exactly what the system is built for." } 
  },
  { 
    id: "c-link-drop", 
    at: 60, 
    type: "dropLink" 
    // Ben tells Michael to drop the link. The CTA button is revealed and Michael posts it in chat.
  },
  { 
    id: "c-affirm-2", 
    at: 75, 
    type: "affirmation" 
  },
  { 
    id: "c-chat-4", 
    at: 90, 
    type: "chat", 
    payload: { author: "Michael", text: "If anyone has questions, drop them here and I'll do my best to answer!" } 
  },
  { 
    id: "c-winner-2", 
    at: 120, 
    type: "showWinner" 
  },
  { 
    id: "c-chat-5", 
    at: 150, 
    type: "chat", 
    payload: { author: "Ben", text: "Notice how deep the Dip got on that last chart right before it snapped back. That's the tell." } 
  },
  { 
    id: "c-affirm-3", 
    at: 180, 
    type: "affirmation" 
  },
  { 
    id: "c-chat-6", 
    at: 210, 
    type: "chat", 
    payload: { author: "Michael", text: "We're seeing a lot of new members joining from the link, welcome aboard!" } 
  }
];