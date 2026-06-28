import { X, AlertTriangle } from "lucide-react";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";
import { sanitizeName } from "../lib/sanitize-name";

interface WaitModalProps {
  open: boolean;
  onClose: () => void;
  /** Attendee's first name, if they've joined — personalizes the headline. */
  name?: string;
}

/**
 * PRE-DROP exit-intent save. Fires when someone tries to leave BEFORE the host
 * drops the access link. It is deliberately LINK-FREE: its only job is to urge
 * them to stay so they don't miss the free access that's still coming.
 *
 * Funnel guardrail: this component must NEVER render the access URL or a claim
 * CTA — that is AccessModal's job, and only post-drop. Keep it copy-only so it
 * can't possibly surface the link early.
 */
export function WaitModal({ open, onClose, name }: WaitModalProps) {
  if (!open) return null;
  // Defensive: the name is user-controlled and this is a strict pre-drop
  // surface, so re-sanitize here too (never echo a raw name / URL).
  const first = sanitizeName(name ?? "");

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-amber-500/50 bg-gradient-to-br from-card via-black to-card p-7 md:p-9 shadow-[0_0_80px_rgba(245,158,11,0.3)] animate-in zoom-in-95 duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ambient glows */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-amber-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />

        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative flex flex-col items-center gap-4 text-center">
          <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-8 w-auto" />

          <div className="flex items-center gap-2 text-amber-400">
            <AlertTriangle className="h-5 w-5" />
            <span className="text-xs font-black uppercase tracking-[0.2em]">
              {first ? `Hold on, ${first}!` : "Hold on!"}
            </span>
          </div>

          <h2
            className="text-2xl md:text-3xl font-black tracking-tight text-white"
            style={{ textShadow: "0 0 40px rgba(245,158,11,0.35)" }}
          >
            Don't leave — your FREE access is about to drop
          </h2>

          <p className="max-w-sm text-sm md:text-base text-white/70">
            Free 30-day access to the full Big Dipper Dashboard drops right here in
            the chat in just a bit. Leave now and you'll miss it. Hang tight, it's
            worth the wait.
          </p>

          <button
            onClick={onClose}
            className="group mt-1 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-4 text-base md:text-lg font-bold text-black shadow-[0_0_30px_rgba(245,158,11,0.5)] transition-all hover:scale-[1.03] hover:bg-amber-400"
          >
            OK, I'll stay 👍
          </button>

          <p className="text-[11px] text-white/40">
            Free access could close when this session ends.
          </p>
        </div>
      </div>
    </div>
  );
}
