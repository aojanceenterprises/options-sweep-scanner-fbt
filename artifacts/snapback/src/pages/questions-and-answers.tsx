import { ArrowRight } from "lucide-react";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";
import { StarfieldBg } from "@/components/starfield-bg";

const UPGRADE_URL =
  "http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-qna-page&utm_medium=qna";

const TWO_YEAR_PRICE = "$497";
const TWO_YEAR_ANCHOR = "$1,994";

export default function QuestionsAndAnswers() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0a0f1e] text-foreground">
      <StarfieldBg />

      {/* Nav */}
      <header className="relative z-10 mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-10 w-auto" />
        <a
          href={UPGRADE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 font-mono text-xs font-bold tracking-tight text-primary transition hover:bg-primary/20"
        >
          UPGRADE
        </a>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl px-5 pb-24">

        {/* Eyebrow + title */}
        <div className="mb-10 text-center">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.25em] text-primary/70">
            Big Dipper Trades
          </div>
          <h1 className="font-mono text-3xl font-black tracking-tight text-white sm:text-4xl">
            Q&amp;A Session
          </h1>
          <p className="mt-3 text-base text-slate-400 leading-relaxed max-w-xl mx-auto">
            Real questions from real members, answered directly. Watch the full
            session below.
          </p>
        </div>

        {/* YouTube embed */}
        <div className="relative overflow-hidden rounded-2xl border border-white/10 shadow-2xl shadow-black/60">
          {/* Glow behind the video */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[60%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-[80px]" />
          <div className="relative aspect-video w-full">
            <iframe
              src="https://www.youtube.com/embed/YREqvA3uoNw?rel=0&modestbranding=1"
              title="Big Dipper Trades Q&amp;A"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="absolute inset-0 h-full w-full"
            />
          </div>
        </div>

        {/* Divider */}
        <div className="my-14 flex items-center gap-4">
          <div className="flex-1 border-t border-white/10" />
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-600">
            Still have questions?
          </span>
          <div className="flex-1 border-t border-white/10" />
        </div>

        {/* Upgrade CTA */}
        <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-primary/5 px-6 py-10 text-center sm:px-10">
          {/* Glow */}
          <div className="pointer-events-none absolute left-1/2 top-0 h-40 w-[60%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-[60px]" />

          <div className="relative">
            <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.25em] text-primary/70">
              Lock in the best rate
            </div>
            <h2 className="font-mono text-2xl font-black tracking-tight text-white sm:text-3xl">
              Upgrade to the 2-Year Plan
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400 max-w-md mx-auto">
              One payment of{" "}
              <span className="font-bold text-white">{TWO_YEAR_PRICE}</span>{" "}
              covers two full years of Big Dipper signals, live dip alerts, and
              everything else inside the dashboard.{" "}
              <span className="text-slate-500 line-through">{TWO_YEAR_ANCHOR}</span>{" "}
              if billed monthly.
            </p>

            <a
              href={UPGRADE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-8 py-4 text-base font-black tracking-tight text-primary-foreground shadow-lg shadow-primary/30 transition hover:bg-primary/90 hover:shadow-primary/40"
            >
              UPGRADE TO 2-YEAR — {TWO_YEAR_PRICE}
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </a>

            <p className="mt-4 text-xs text-slate-600">
              One-time payment. No subscription. No renewal surprises.
            </p>
          </div>
        </div>

      </main>
    </div>
  );
}
