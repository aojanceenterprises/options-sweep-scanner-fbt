import React, { useState, useRef, useEffect } from "react";
import { ChatMessageData } from "../lib/chat-types";
import { ChatMessage } from "./chat-message";
import { Send, Users, Pin, ArrowRight } from "lucide-react";
import { useDriftingCount } from "../hooks/use-drifting-count";

interface WebinarChatProps {
  messages: ChatMessageData[];
  onSendMessage: (text: string, name: string) => void;
  isMichaelTyping: boolean;
  /** Called once when the attendee enters their name and joins — lifts the name up for personalization. */
  onJoin?: (name: string) => void;
  /** Once the host drops the link, a pinned access bar sticks to the top of the chat. */
  linkDropped?: boolean;
  accessUrl?: string;
}

export function WebinarChat({ messages, onSendMessage, isMichaelTyping, onJoin, linkDropped, accessUrl }: WebinarChatProps) {
  const [visitorName, setVisitorName] = useState("");
  const [hasJoined, setHasJoined] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  // Stable random starting count per browser session (380–430), drifts ±4
  const [viewerSeed] = useState(() => {
    const key = "bdt_viewer_seed";
    try {
      const stored = sessionStorage.getItem(key);
      if (stored) return parseInt(stored, 10);
    } catch { /* private browsing */ }
    const n = 380 + Math.floor(Math.random() * 51);
    try { sessionStorage.setItem(key, String(n)); } catch { /* ok */ }
    return n;
  });
  const viewerCount = useDriftingCount(viewerSeed, -3, 4, 3000);

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isMichaelTyping]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (visitorName.trim()) {
      setHasJoined(true);
      onJoin?.(visitorName.trim());
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasJoined || !inputValue.trim()) return;
    onSendMessage(inputValue.trim(), visitorName);
    setInputValue("");
  };

  return (
    <div className="flex flex-col h-[440px] md:h-[600px] md:sticky md:top-20 bg-card/80 border border-white/10 rounded-xl overflow-hidden backdrop-blur-sm shadow-2xl flex-shrink-0 w-full md:w-[320px] lg:w-[360px]">
      
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/40">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <h3 className="font-bold text-white tracking-wide">LIVE CHAT</h3>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-mono text-white/60 bg-white/5 px-2 py-1 rounded">
          <Users className="w-3.5 h-3.5" />
          <span>{viewerCount} watching</span>
        </div>
      </div>

      {/* Pinned access bar — only after the host drops the link */}
      {linkDropped && accessUrl && (
        <a
          href={accessUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-2.5 px-4 py-2.5 bg-amber-500/15 border-b border-amber-500/30 hover:bg-amber-500/25 transition-colors animate-in fade-in slide-in-from-top-2 duration-500"
        >
          <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0 fill-current" />
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400/90">
              Pinned · Free Access
            </div>
            <div className="text-xs text-white/80 truncate">Tap to claim your free 30-day access</div>
          </div>
          <ArrowRight className="w-4 h-4 text-amber-400 shrink-0 transition-transform group-hover:translate-x-0.5" />
        </a>
      )}

      {/* Message Feed */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 flex flex-col gap-1 chat-scrollbar scroll-smooth"
      >
        {messages.map(msg => (
          <ChatMessage key={msg.id} message={msg} />
        ))}
        {isMichaelTyping && (
          <div className="flex gap-2 items-center text-sm py-1.5 px-3 text-blue-400/70 italic">
            <span>Micheal is typing</span>
            <span className="flex gap-0.5">
              <span className="w-1 h-1 bg-blue-400/70 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1 h-1 bg-blue-400/70 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1 h-1 bg-blue-400/70 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </span>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="p-4 border-t border-white/10 bg-black/40">
        {!hasJoined ? (
          <form onSubmit={handleJoin} className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
              <span className="text-lg inline-block animate-bounce">👋</span>
              <span>Enter your name to join the live chat</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                autoFocus
                placeholder="Your first name..."
                value={visitorName}
                onChange={e => setVisitorName(e.target.value)}
                className="flex-1 bg-black/60 border-2 border-amber-400/70 rounded-md px-3 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/40 transition-all shadow-[0_0_20px_rgba(251,191,36,0.3)]"
                required
              />
              <button 
                type="submit"
                disabled={!visitorName.trim()}
                className="bg-amber-400 hover:bg-amber-300 text-black px-5 py-2.5 rounded-md text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-amber-500/30 whitespace-nowrap"
              >
                Join
              </button>
            </div>
            <p className="text-[11px] text-white/45">It's free, say hi and chat live with everyone 👇</p>
          </form>
        ) : (
          <form onSubmit={handleSend} className="flex gap-2">
            <input
              type="text"
              placeholder={`Chatting as ${visitorName}...`}
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
              className="flex-1 bg-black/50 border border-white/20 rounded-md px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50 transition-all"
            />
            <button 
              type="submit"
              disabled={!inputValue.trim()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-3 py-2 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}