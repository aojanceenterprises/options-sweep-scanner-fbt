export type AuthorKind = "host" | "mod" | "attendee" | "user";

export interface ChatMessageData {
  id: string;
  author: string;
  kind: AuthorKind;
  text: string;
  timestamp: number; // Unix timestamp
  variant?: "winner" | "link";
  /** For variant "link": the clickable access URL (only ever set AFTER the dropLink cue fires). */
  href?: string;
}
