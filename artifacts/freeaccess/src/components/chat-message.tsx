import React from "react";
import { ChatMessageData } from "../lib/chat-types";
import { Shield, Star, User } from "lucide-react";

export function ChatMessage({ message }: { message: ChatMessageData }) {
  const isHost = message.kind === "host";
  const isMod = message.kind === "mod";
  const isUser = message.kind === "user";
  
  // Choose visual styling based on the author kind
  let containerClasses = "flex gap-3 text-sm py-1.5 px-3 rounded-md transition-colors ";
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

  return (
    <div className={containerClasses}>
      <div className="flex-1 min-w-0">
        <span className={nameClasses}>
          {isHost && <Star className="w-3.5 h-3.5 fill-primary" />}
          {isMod && <Shield className="w-3.5 h-3.5 fill-blue-400 text-blue-400" />}
          {message.author}
          {(isHost || isMod) && (
            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-sm bg-black/40 border border-white/10 font-bold ml-1 opacity-80">
              {isHost ? "Host" : "Mod"}
            </span>
          )}
        </span>
        <span className="opacity-40 px-1.5 text-xs select-none">:</span>
        <span className={textClasses}>{message.text}</span>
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