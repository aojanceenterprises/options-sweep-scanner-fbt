import React, { useState, useRef, useEffect } from "react";
import { ChatMessageData } from "../lib/chat-types";
import { ChatMessage } from "./chat-message";
import { Send, Users } from "lucide-react";
import { useDriftingCount } from "../hooks/use-drifting-count";

interface WebinarChatProps {
  messages: ChatMessageData[];
  onSendMessage: (text: string, name: string) => void;
  isMichaelTyping: boolean;
}

export function WebinarChat({ messages, onSendMessage, isMichaelTyping }: WebinarChatProps) {
  const [visitorName, setVisitorName] = useState("");
  const [hasJoined, setHasJoined] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const viewerCount = useDriftingCount(842, -3, 4, 3000);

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
            <span>Michael is typing</span>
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
            <label className="text-xs font-medium text-white/60 uppercase tracking-wider">
              Join the conversation
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Enter your first name..."
                value={visitorName}
                onChange={e => setVisitorName(e.target.value)}
                className="flex-1 bg-black/50 border border-white/20 rounded-md px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50 transition-all"
                required
              />
              <button 
                type="submit"
                disabled={!visitorName.trim()}
                className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-md text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-white/10"
              >
                Join
              </button>
            </div>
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