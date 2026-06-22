import { Slide, Kicker } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideTwoYearMath() {
  return (
    <Slide showClaim pad={false} className="justify-center px-[6vw]">
      <div className="max-w-[78vw] mx-auto flex flex-col items-center text-center w-full">
        <Kicker color="text-primary">THE SIMPLE MATH</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[4.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
          Two years, locked at today's rate
        </h1>
        <div className="mt-[5vh] grid grid-cols-2 gap-[2vw] w-full max-w-[60vw]">
          <div className="rounded-2xl border border-white/12 bg-card/70 px-[2vw] py-[3vh]">
            <div className="font-mono text-[1.1vw] tracking-[0.22em] text-muted uppercase">Planned rate after the free group</div>
            <div className="mt-[1.5vh] font-display font-black text-[3.2vw] text-text">
              {OFFER.annualRate}<span className="text-[1.6vw] text-muted">/yr</span>
            </div>
          </div>
          <div className="rounded-2xl border border-primary/60 bg-primary/10 px-[2vw] py-[3vh]">
            <div className="font-mono text-[1.1vw] tracking-[0.22em] text-muted uppercase">Lock in now — two full years</div>
            <div className="mt-[1.5vh] font-display font-black text-[3.2vw] text-primary">
              {OFFER.twoYearPrice}<span className="text-[1.6vw] text-muted"> one-time</span>
            </div>
          </div>
        </div>
        <p className="mt-[4vh] text-[1.9vw] text-muted max-w-[56vw] [text-wrap:pretty]">
          If we charge the going rate we're planning, two years would run {OFFER.annualRate} a year. Locking in today takes the price off the table — one payment, no renewals for two years.
        </p>
      </div>
    </Slide>
  );
}
