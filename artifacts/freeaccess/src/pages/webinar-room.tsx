import React, { useState, useCallback, useRef, useEffect } from "react";
import { VimeoPlayer } from "../components/vimeo-player";
import { WebinarChat } from "../components/webinar-chat";
import { StarfieldBg } from "../components/starfield-bg";
import { ChatMessageData } from "../lib/chat-types";
import { useAmbientChatter } from "../hooks/use-ambient-chatter";
import { useModeratorChatter } from "../hooks/use-moderator-chatter";
import { useCueEngine } from "../hooks/use-cue-engine";
import { useWebinarChat, useListSignals } from "@workspace/api-client-react";
import { CUE_SCHEDULE, WebinarCue } from "../lib/cue-schedule";
import { ArrowRight } from "lucide-react";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";

// Hard Guardrail Constant
const ACCESS_URL = "https://www.findbettertrades.com/big";

export function WebinarRoom() {
  const [videoTime, setVideoTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [linkDropped, setLinkDropped] = useState(false);
  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [isMichaelTyping, setIsMichaelTyping] = useState(false);
  
  const chatMutation = useWebinarChat();
  
  // Prefetch winners for the showWinner cue
  const { data: winners } = useListSignals({ status: "won", limit: 5 });
  const winnerIndexRef = useRef(0);
  const spamTimers = useRef<NodeJS.Timeout[]>([]);

  // Clear any pending link-spam timers on unmount
  useEffect(() => {
    return () => {
      spamTimers.current.forEach(clearTimeout);
    };
  }, []);

  const addMessage = useCallback((msg: Omit<ChatMessageData, "id" | "timestamp">) => {
    setMessages(prev => [
      ...prev,
      {
        ...msg,
        id: Math.random().toString(36).substring(2, 9),
        timestamp: Date.now()
      }
    ]);
  }, []);

  // 1. Ambient Chatter (attendees)
  useAmbientChatter(isPlaying, addMessage);

  // 1b. Moderator presence (Michael reacts to / answers the room periodically)
  useModeratorChatter(isPlaying, addMessage);

  // 2. Cue Engine
  useCueEngine(videoTime, isPlaying, (cue: WebinarCue) => {
    switch (cue.type) {
      case "chat":
        if (cue.payload) {
          const kind = cue.payload.author === "Ben" ? "host" : 
                       cue.payload.author === "Michael" ? "mod" : "attendee";
          addMessage({
            author: cue.payload.author,
            kind,
            text: cue.payload.text
          });
        }
        break;

      case "affirmation": {
        // A wave of short responses that match what Ben just asked the room to
        // type. Driven by payload.kind so it lines up with the transcript.
        const POOLS: Record<string, string[]> = {
          fired: ["FIRED UP 🔥", "fired up!!", "so fired up", "im fired up 🔥", "lets gooo", "🔥🔥🔥", "ready to roll", "pumped!"],
          ready: ["ready", "im ready", "READY", "ready to go", "lets do it", "🙋", "ready when you are"],
          yes: ["yes", "YES", "yes!", "yess", "100% yes", "yes please", "absolutely", "yep", "for sure"],
          one: ["1", "1!", "1 ✋", "definitely 1", "1 for sure", "1️⃣", "thats a 1"],
          in: ["I'm in", "im in!", "IN", "count me in", "im in 🙌", "in for sure", "lets go im in", "100% in"],
        };
        const kind: string = cue.payload?.kind ?? "yes";
        const pool = POOLS[kind] ?? POOLS.yes;
        const defaultNames = ["Sarah", "Jonathan", "Chris", "Kevin", "Robert", "Alex_99", "Megan", "Tony", "Priya", "Derek", "James", "Casey", "Nick", "Lauren"];
        const names: string[] = cue.payload?.names ?? defaultNames;
        const ordered = Array.isArray(cue.payload?.names); // keep supplied names in order
        const high = cue.payload?.intensity === "high";
        const count = ordered
          ? names.length
          : high
          ? Math.floor(Math.random() * 4) + 7 // 7–10
          : Math.floor(Math.random() * 3) + 4; // 4–6

        for (let i = 0; i < count; i++) {
          const author = ordered ? names[i] : names[Math.floor(Math.random() * names.length)];
          const delay = ordered ? 600 + i * 1000 : Math.random() * (high ? 3500 : 2500) + 400;
          const t = setTimeout(() => {
            addMessage({ author, kind: "attendee", text: pool[Math.floor(Math.random() * pool.length)] });
          }, delay);
          spamTimers.current.push(t);
        }
        break;
      }

      case "dropLink": {
        addMessage({
          author: "Ben",
          kind: "host",
          text: "Okay — I'm dropping the link RIGHT NOW. Michael, post it for everyone!"
        });

        const dropT = setTimeout(() => {
          setLinkDropped(true);
          addMessage({
            author: "Michael",
            kind: "mod",
            variant: "link",
            href: ACCESS_URL,
            text: "🎉🎉 HERE IT IS! Your FREE 30-day access to the Big Dipper Dashboard 👉 www.findbettertrades.com/big"
          });
        }, 1500);
        spamTimers.current.push(dropT);

        // The rush — attendees react to the drop so it feels like a real room
        const rushNames = ["Sarah", "TraderTom", "Megan", "Marcus", "Jonathan", "Priya"];
        const rushLines = ["got it! 🙌", "signed up!", "30 days free lets gooo", "claiming now", "thank you Ben!!", "in! ✅"];
        rushNames.forEach((name, i) => {
          const t = setTimeout(() => {
            addMessage({ author: name, kind: "attendee", text: rushLines[i] });
          }, 2600 + i * 1300);
          spamTimers.current.push(t);
        });
        break;
      }

      case "linkReminder":
        // Michael re-posts the clickable link. These cues are ALWAYS scheduled
        // after dropLink, so the guardrail (no link pre-drop) holds.
        addMessage({
          author: "Michael",
          kind: "mod",
          variant: "link",
          href: ACCESS_URL,
          text: cue.payload?.text ?? "Link's still open 👉 www.findbettertrades.com/big"
        });
        break;

      case "showWinner":
        if (winners && winners.length > 0) {
          const winner = winners[winnerIndexRef.current % winners.length];
          winnerIndexRef.current++;
          
          let text = `Recent Big Dipper winner: ${winner.symbol} entry to exit +${winner.pnlPercent?.toFixed(1)}%`;
          if (winner.optionSignal && winner.optionSignal.estimatedGainPct) {
            text += `, and the calls ran +${winner.optionSignal.estimatedGainPct.toFixed(0)}%`;
          }
          
          addMessage({
            author: "Michael",
            kind: "mod",
            variant: "winner",
            text
          });
        } else {
          // No fabricated numbers — keep it generic until real winners load
          addMessage({
            author: "Michael",
            kind: "mod",
            text: "We've had a great run of winners lately — Ben will break down the latest setups in a moment."
          });
        }
        break;
    }
  });

  // Handle real user messages
  const handleSendMessage = async (text: string, name: string) => {
    addMessage({
      author: name,
      kind: "user",
      text
    });

    setIsMichaelTyping(true);

    try {
      // Format history for context
      const history = messages
        .filter(m => m.kind === "user" || m.kind === "mod")
        .slice(-5)
        .map((m): { role: "user" | "michael"; text: string } => ({
          role: m.kind === "user" ? "user" : "michael",
          text: m.text
        }));

      const res = await chatMutation.mutateAsync({
        data: {
          name,
          message: text,
          linkDropped,
          history
        }
      });

      setIsMichaelTyping(false);
      
      // Artificial slight delay to feel natural
      setTimeout(() => {
        addMessage({
          author: "Michael",
          kind: "mod",
          text: res.reply
        });
      }, 400);

    } catch (err) {
      console.error("Failed to get chat reply", err);
      setIsMichaelTyping(false);
    }
  };

  return (
    <div className="min-h-screen relative font-sans selection:bg-primary/30">
      <StarfieldBg />
      
      {/* Top Banner */}
      <header className="sticky top-0 z-40 bg-black/60 backdrop-blur-xl border-b border-white/10 h-16 flex items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-3">
          <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-9 md:h-10 w-auto" />
          <span className="text-primary font-mono text-xs md:text-sm tracking-widest bg-primary/10 px-2 py-1 rounded border border-primary/20 font-bold">LIVE</span>
        </div>
        
        {/* Pinned Access Button (Only after linkDropped) */}
        {linkDropped && (
          <a 
            href={ACCESS_URL} 
            target="_blank" 
            rel="noopener noreferrer"
            className="animate-in fade-in slide-in-from-top-4 duration-500 bg-amber-500 hover:bg-amber-400 text-black px-4 py-2 rounded-md font-bold text-sm md:text-base flex items-center gap-2 shadow-[0_0_20px_rgba(245,158,11,0.4)] transition-all hover:scale-105"
          >
            Claim Full Access <ArrowRight className="w-4 h-4" />
          </a>
        )}
      </header>

      <main className="max-w-[1600px] mx-auto px-4 py-6 md:py-8 lg:py-12 flex flex-col md:flex-row gap-6 lg:gap-8">
        
        {/* Main Content Area (Video) */}
        <div className="flex-1 flex flex-col gap-6">
          {/* Live status bar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <div className="inline-flex items-center gap-2 self-start bg-red-500/10 border border-red-500/30 rounded-full px-3 py-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
              </span>
              <span className="text-red-400 font-semibold text-xs uppercase tracking-wide">Live Training In Progress</span>
            </div>
            <p className="text-white/40 text-xs sm:text-sm">
              Please don't refresh or close this page — you'll lose your spot.
            </p>
          </div>

          <VimeoPlayer 
            videoId={1204552472}
            isPlaying={isPlaying}
            onPlayStart={() => setIsPlaying(true)}
            onTimeUpdate={setVideoTime}
          />
          
          {/* Prominent Access Banner (Only after linkDropped) */}
          {linkDropped && (
            <div className="animate-in zoom-in-95 duration-700 bg-gradient-to-r from-amber-500/20 to-orange-600/20 border border-amber-500/40 p-6 md:p-8 rounded-xl flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
              <div className="absolute inset-0 bg-amber-500/10 animate-pulse pointer-events-none" style={{ animationDuration: '3s' }} />
              <div>
                <h3 className="text-2xl font-bold text-white mb-1">Your free access is unlocked.</h3>
                <p className="text-amber-200/80">Tap below to claim your spot before Ben wraps up the session.</p>
              </div>
              <a 
                href={ACCESS_URL} 
                target="_blank" 
                rel="noopener noreferrer"
                className="w-full md:w-auto text-center bg-amber-500 hover:bg-amber-400 text-black px-8 py-4 rounded-lg font-bold text-lg shadow-[0_0_30px_rgba(245,158,11,0.5)] transition-all hover:scale-105"
              >
                Claim Free Access
              </a>
            </div>
          )}
        </div>

        {/* Sidebar Chat */}
        <WebinarChat 
          messages={messages} 
          onSendMessage={handleSendMessage}
          isMichaelTyping={isMichaelTyping}
        />
        
      </main>
    </div>
  );
}