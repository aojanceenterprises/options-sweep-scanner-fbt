import { ArrowRight, CheckCircle2, Clock, Flame } from "lucide-react";
import { OFFER } from "../lib/offer";
import { useCountdown } from "../hooks/use-countdown";
import { useSpotsRemaining } from "../hooks/use-spots-remaining";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";

interface OfferRecapProps {
  /** Live access URL — only ever passed in once linkDropped is true. */
  accessUrl: string;
  /** Attendee's first name (from the chat join). Personalizes the recap when present. */
  name?: string;
  /** Timestamp the urgency countdown runs to — set when the link drops. */
  deadline?: number | null;
}

/**
 * The "money slide" rebuilt as a live in-room card — branded recap of the offer
 * (free 30-day access + the price stack) with the big CTA. Rendered ONLY after
 * the host's dropLink cue fires (gated by the parent), per the funnel guardrail.
 */
export function OfferRecap({ accessUrl, name, deadline = null }: OfferRecapProps) {
  const { minutes, seconds, done } = useCountdown(deadline);
  const spots = useSpotsRemaining(true, OFFER.spotsStart, OFFER.spotsFloor);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  return (
    <div className="animate-in zoom-in-95 fade-in duration-700 relative overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-card/90 via-black/60 to-card/90 p-6 md:p-8 shadow-[0_0_60px_rgba(34,211,238,0.15)]">
      {/* ambient glows */}
      <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />

      <div className="relative flex flex-col gap-6">
        {/* header */}
        <div className="flex items-center justify-between gap-4">
          <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-8 md:h-9 w-auto" />
          <span className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 font-mono text-[10px] md:text-xs font-bold uppercase tracking-widest text-primary">
            Access Unlocked
          </span>
        </div>

        {/* urgency countdown */}
        {deadline != null && (
          <div
            className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-bold ${
              done
                ? "border-red-500/40 bg-red-500/10 text-red-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-300"
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" />
            {done ? (
              <span>Closing now — claim before it's gone</span>
            ) : (
              <span>
                Free access closes in{" "}
                <span className="font-mono tabular-nums">
                  {mm}:{ss}
                </span>
              </span>
            )}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-center">
          {/* left: headline + price stack */}
          <div>
            <h3
              className="text-2xl md:text-3xl font-black tracking-tight text-white"
              style={{ textShadow: "0 0 40px rgba(34,211,238,0.35)" }}
            >
              {name ? `${name}, your ` : "Your "}
              <span className="text-primary">free 30-day access</span> is unlocked.
            </h3>
            <p className="mt-2 text-sm md:text-base text-white/60">
              The full Big Dipper Dashboard — every signal, every setup — free for 30 days.
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/10 pb-2">
                <span className="font-mono text-xs uppercase tracking-wider text-white/50">Special Offer</span>
                <span className="font-black text-lg text-primary">
                  {OFFER.freeLabel}{" "}
                  <span className="text-xs font-bold text-white/50">{OFFER.trialDays}-day access</span>
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-b border-white/10 pb-2">
                <span className="font-mono text-xs uppercase tracking-wider text-white/50">Regular Price</span>
                <span className="font-black text-base text-white/50 line-through decoration-amber-500/70">
                  {OFFER.annualRate}/yr
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-mono text-xs uppercase tracking-wider text-white/50">Lock In Today</span>
                <span className="font-black text-lg text-emerald-400">
                  {OFFER.twoYearPrice}{" "}
                  <span className="text-xs font-bold text-white/50">/ {OFFER.twoYearLabel}</span>
                </span>
              </div>
            </div>
          </div>

          {/* right: URL + CTA */}
          <div className="flex flex-col items-stretch gap-3 rounded-xl border border-white/10 bg-black/30 p-5">
            <div className="text-center">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/40">Go to</div>
              <div className="mt-1 font-mono font-black text-base md:text-lg text-primary break-all">
                {OFFER.url}
              </div>
            </div>

            {name && (
              <p className="text-center text-[11px] font-semibold text-white/55">
                Reserved for {name} 👇
              </p>
            )}

            <a
              href={accessUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-4 text-base md:text-lg font-bold text-black shadow-[0_0_30px_rgba(245,158,11,0.5)] transition-all hover:scale-[1.03] hover:bg-amber-400"
            >
              Claim Free Access
              <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
            </a>

            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-amber-300">
              <Flame className="h-3.5 w-3.5 shrink-0" />
              Only {spots} free spots left in this session
            </div>

            <p className="text-center text-[11px] text-white/40">
              {OFFER.stackValue} in tools &amp; bonuses — yours free for 30 days
            </p>
            <p className="text-center text-[11px] font-semibold text-amber-400/80">
              Free access could close when this session ends — we can't promise it'll stay open.
            </p>
          </div>
        </div>

        {/* risk reversal */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-white/10 pt-4">
          {OFFER.riskReversal.map((r) => (
            <span key={r} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300/90">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {r}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
