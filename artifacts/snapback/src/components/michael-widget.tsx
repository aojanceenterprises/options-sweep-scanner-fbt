import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { MessageCircle, X, Send, Sparkles } from "lucide-react";
import { useWebinarChat, useListSignals } from "@workspace/api-client-react";
import { useClaimUrl } from "@/hooks/use-claim-url";

type Role = "user" | "michael";
interface Msg {
  id: string;
  role: Role;
  text: string;
}

const GREETING =
  "hey! i'm Micheal, the chat helper here. ask me anything about Big Dipper Trades, or want to hear a recent winner?";

// Starter questions shown as tap-to-send chips so people aren't staring at a
// blank box. They steer toward the questions that actually move someone to sign up.
const QUICK_REPLIES = [
  "Any recent winners?",
  "Does this actually work?",
  "How much is it?",
  "Do I need experience?",
] as const;

let idSeq = 0;
const nextId = () => `m${Date.now()}_${idSeq++}`;

/**
 * Floating "Micheal" chat helper for the /bdtinterest sales page. Same persona,
 * voice and guardrails as the webinar's Micheal, but runs in page mode: he points
 * people to the on-page "Free Access" button and can cite the REAL recent winners
 * pulled from the dashboard (never fabricated). The /big access link is shown on
 * this page, so linkDropped is true (the webinar pre-drop guardrail is scoped to
 * /freeaccess only).
 */
export function MichaelWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([
    { id: nextId(), role: "michael", text: GREETING },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [asked, setAsked] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const chat = useWebinarChat();
  const claimUrl = useClaimUrl();

  // Real recent winners straight from the dashboard — honest, never invented.
  const { data: winners } = useListSignals({ status: "won", limit: 5 });
  const winnerLines = useMemo(
    () =>
      (winners ?? [])
        .filter((w) => typeof w.pnlPercent === "number")
        .slice(0, 5)
        .map((w) => `${w.symbol} ran +${w.pnlPercent!.toFixed(1)}% entry to exit`),
    [winners],
  );

  // Auto-scroll on new messages / typing.
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || typing) return;

      // History is the conversation BEFORE this turn (the backend appends the
      // current message as the last user turn itself).
      const history = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, { id: nextId(), role: "user", text: trimmed }]);
      setInput("");
      setAsked(true);
      setTyping(true);

      const startedAt = Date.now();
      try {
        const res = await chat.mutateAsync({
          data: {
            name: "",
            message: trimmed,
            linkDropped: true,
            history,
            mode: "page",
            winners: winnerLines,
          },
        });
        // Make it feel like a real person typing: hold the "typing" bubble for a
        // beat that scales with how long the reply is, minus time already spent
        // waiting on the network. Keeps replies from snapping back instantly.
        const target = Math.min(600 + res.reply.length * 28, 3200);
        const remaining = target - (Date.now() - startedAt);
        if (remaining > 0) await new Promise((r) => setTimeout(r, remaining));
        setMessages((prev) => [...prev, { id: nextId(), role: "michael", text: res.reply }]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: "michael",
            text: "oop, i glitched for a sec. mind asking that again?",
          },
        ]);
      } finally {
        setTyping(false);
      }
    },
    [messages, typing, chat, winnerLines],
  );

  return (
    <>
      {/* Launcher bubble */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close chat" : "Chat with Micheal"}
        className="fixed bottom-5 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl shadow-primary/40 transition hover:scale-105 hover:bg-primary/90 sm:right-6"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {!open && (
          <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-background bg-emerald-400" />
        )}
      </button>

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-24 right-4 z-50 flex h-[520px] max-h-[calc(100vh-8rem)] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-card/95 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-4 duration-300 sm:right-6 sm:w-[380px]">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-white/10 bg-black/40 px-4 py-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/60 text-primary-foreground">
              <Sparkles className="h-4 w-4" />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-sm font-bold tracking-tight text-white">Micheal</div>
              <div className="text-[11px] text-emerald-400">Online · ask me anything</div>
            </div>
            <a
              href={claimUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground transition hover:bg-primary/90"
            >
              Free Access
            </a>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto p-4">
            {messages.map((m) => (
              <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={
                    "max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed " +
                    (m.role === "user"
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm bg-white/[0.06] text-slate-200")
                  }
                >
                  {m.text}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start">
                <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-white/[0.06] px-3.5 py-3">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: "0ms" }} />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: "150ms" }} />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            )}
          </div>

          {/* Quick-reply starter chips — only before the first question */}
          {!asked && (
            <div className="flex flex-wrap gap-1.5 border-t border-white/10 bg-black/20 px-3 pt-2.5">
              {QUICK_REPLIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  disabled={typing}
                  className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs text-primary transition hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex items-center gap-2 border-t border-white/10 bg-black/40 p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Micheal anything..."
              className="flex-1 rounded-lg border border-white/15 bg-black/50 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
