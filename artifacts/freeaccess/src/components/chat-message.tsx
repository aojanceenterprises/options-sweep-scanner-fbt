import React from "react";
import { ChatMessageData } from "../lib/chat-types";
import { Shield, Star } from "lucide-react";
import michaelPhoto from "@assets/image_1782492142094.png";

// Deterministic avatar color per attendee name — same name always gets the
// same circle color, so the chat feels like consistent real people.
const AVATAR_PALETTE = [
  "bg-rose-500", "bg-orange-500", "bg-amber-500", "bg-emerald-500",
  "bg-teal-500", "bg-cyan-500", "bg-sky-500", "bg-indigo-500",
  "bg-violet-500", "bg-fuchsia-500", "bg-pink-500", "bg-lime-600",
];

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function ChatMessage({ message }: { message: ChatMessageData }) {
  const isHost = message.kind === "host";
  const isMod = message.kind === "mod";
  const isUser = message.kind === "user";

  // Choose visual styling based on the author kind
  let containerClasses = "flex items-start gap-2.5 text-sm py-1.5 px-3 rounded-md transition-colors ";
  let nameClasses = "font-bold whitespace-nowrap flex items-center gap-1.5 ";
  let textClasses = "text-foreground leading-relaxed ";

  if (isHost) {
    containerClasses += "bg-primary/10 border border-primary/20 my-1";
    nameClasses += "text-primary";
  } else if (isMod) {
    containerClasses += "bg-secondary border border-white/5 my-1";
    nameClasses += "text-blue-400";
    textClasses = "text-blue-100/90";
  } else if (isUser) {
    containerClasses += "bg-white/5";
    nameClasses += "text-white";
  } else {
    containerClasses += "hover:bg-white/5";
    nameClasses += "text-white/60 font-medium";
    textClasses = "text-white/80";
  }

  if (message.variant === "winner") {
    textClasses = "text-emerald-400 font-semibold ";
  }

  const isLink = message.variant === "link" && !!message.href;

  // Avatar — a little circular "guy" for every chatter. Some personas (the support
  // team) carry a real photo; everyone else gets a deterministic colored initial.
  const avatarBg = isHost
    ? "bg-primary text-primary-foreground"
    : isMod
    ? "bg-blue-500 text-white"
    : `${colorForName(message.author)} text-white`;
  const initial = (message.author.trim()[0] ?? "?").toUpperCase();
  // Micheal runs the room as FBT Support — he always carries his real photo.
  // Other personas can opt into a photo via avatarUrl.
  const photoUrl = message.avatarUrl ?? (isMod ? michaelPhoto : undefined);
  const hasPhoto = !!photoUrl;

  return (
    <div className={containerClasses}>
      <div
        className={`shrink-0 w-7 h-7 mt-0.5 rounded-full flex items-center justify-center text-xs font-bold select-none shadow-sm ring-1 ring-black/20 overflow-hidden ${hasPhoto ? "bg-black/30" : avatarBg}`}
        aria-hidden="true"
      >
        {hasPhoto ? (
          <img src={photoUrl} alt="" className="w-full h-full object-cover" />
        ) : isHost ? (
          <Star className="w-3.5 h-3.5 fill-current" />
        ) : isMod ? (
          <Shield className="w-3.5 h-3.5 fill-current" />
        ) : (
          initial
        )}
      </div>
      <div className="flex-1 min-w-0">
        {/* Name on its own line, message below — clean modern chat look, no colon. */}
        <div className={nameClasses}>
          {message.author}
          {(isHost || isMod) && (
            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-sm bg-black/40 border border-white/10 font-bold opacity-80">
              {isHost ? "Host" : "FBT Support"}
            </span>
          )}
        </div>
        <div className={`${textClasses} break-words`}>{message.text}</div>
        {isLink && (
          <a
            href={message.href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm px-4 py-2.5 rounded-md shadow-[0_0_20px_rgba(245,158,11,0.45)] transition-all hover:scale-[1.02] animate-pulse"
            style={{ animationDuration: "2.5s" }}
          >
            Claim Free Access →
          </a>
        )}
      </div>
    </div>
  );
}
