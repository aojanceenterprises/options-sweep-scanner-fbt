import { Slide } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideUpgradeCard() {
  return (
    <Slide showClaim pad={false} showDipper={false} className="justify-center px-[6vw] py-[3vh]">
      <div className="w-full max-w-[60vw] mx-auto flex flex-col items-center text-center">
        <div className="font-mono text-[1.3vw] font-bold tracking-[0.4em] uppercase text-primary">
          NEXT-PAGE UPGRADE
        </div>
        <h1 className="mt-[2vh] font-display font-black text-[4vw] leading-[1.02] tracking-tight text-text [text-wrap:balance]">
          Lock in {OFFER.twoYearLabel}
        </h1>
        <div
          className="mt-[4vh] w-full rounded-3xl border border-primary/50 bg-card/70 px-[4vw] py-[4vh]"
          style={{ boxShadow: "0 0 60px rgba(34,211,238,0.22)" }}
        >
          <div className="flex items-baseline justify-center gap-[1.5vw]">
            <span className="font-display font-black text-[6vw] leading-none text-primary">{OFFER.twoYearPrice}</span>
            <span className="text-[2vw] text-muted">one-time</span>
          </div>
          <div className="mt-[1.5vh] text-[1.9vw] text-muted">
            The planned rate is {OFFER.annualRate}/year. If that's where we land, this locks in two full years for less than one planned year.
          </div>
          <div className="mt-[3.5vh] flex flex-col gap-[1.6vh] text-left">
            <div className="flex items-center gap-[1.2vw] text-[1.9vw] text-text">
              <span className="text-primary font-bold">✓</span> Everything you have today, kept
            </div>
            <div className="flex items-center gap-[1.2vw] text-[1.9vw] text-text">
              <span className="text-primary font-bold">✓</span> No renewals for two years
            </div>
            <div className="flex items-center gap-[1.2vw] text-[1.9vw] text-text">
              <span className="text-primary font-bold">✓</span> Locked at today's rate
            </div>
          </div>
        </div>
        <p className="mt-[2.5vh] text-[1.6vw] text-muted max-w-[46vw] [text-wrap:pretty]">
          Completely optional. The access you claimed today is yours to use — this just locks it in for two full years at today's rate.
        </p>
      </div>
    </Slide>
  );
}
