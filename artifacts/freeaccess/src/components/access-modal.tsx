import { ArrowRight, CheckCircle2, X } from "lucide-react";
import { OFFER } from "../lib/offer";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";

interface AccessModalProps {
  open: boolean;
  onClose: () => void;
  /** Live access URL — only ever passed in once linkDropped is true. */
  accessUrl: string;
  headline: string;
  sub: string;
  cta: string;
}

/**
 * A big, closeable, branded "claim your free access" modal. Driven by the parent
 * for two moments (both POST link-drop, per the funnel guardrail):
 *   1. exit-intent — someone moves to leave the tab after the drop
 *   2. the end-of-talk CTA cue — the last thing on screen is the free-access push
 * It is always rendered behind a `linkDropped` gate in the parent so the URL can
 * never surface before the host drops it.
 */
export function AccessModal({ open, onClose, accessUrl, headline, sub, cta }: AccessModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-primary/40 bg-gradient-to-br from-card via-black to-card p-7 md:p-9 shadow-[0_0_80px_rgba(34,211,238,0.25)] animate-in zoom-in-95 duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ambient glows */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />

        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative flex flex-col items-center gap-4 text-center">
          <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-9 w-auto" />
          <h2
            className="text-2xl md:text-3xl font-black tracking-tight text-white"
            style={{ textShadow: "0 0 40px rgba(34,211,238,0.35)" }}
          >
            {headline}
          </h2>
          <p className="max-w-sm text-sm md:text-base text-white/70">{sub}</p>

          <a
            href={accessUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="group mt-1 flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-4 text-base md:text-lg font-bold text-black shadow-[0_0_30px_rgba(245,158,11,0.5)] transition-all hover:scale-[1.03] hover:bg-amber-400"
          >
            {cta}
            <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
          </a>
          <p className="font-mono text-xs font-bold text-primary break-all">{OFFER.url}</p>
          <p className="text-[11px] text-white/40">
            {OFFER.stackValue} in tools &amp; bonuses — yours free for 30 days
          </p>

          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
            {OFFER.riskReversal.map((r) => (
              <span key={r} className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300/90">
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                {r}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
