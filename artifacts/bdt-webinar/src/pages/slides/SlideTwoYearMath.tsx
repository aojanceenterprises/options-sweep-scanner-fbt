import { Slide, Kicker } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideTwoYearMath() {
  return (
    <Slide showClaim pad={false} className="justify-center px-[6vw]">
      <div className="max-w-[78vw] mx-auto flex flex-col items-center text-center w-full">
        <Kicker color="text-primary">THE SIMPLE MATH</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[4.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
          Two years at the going rate — or one payment.
        </h1>
        <div className="mt-[5vh] grid grid-cols-2 gap-[2vw] w-full max-w-[60vw]">
          <div className="rounded-2xl border border-white/12 bg-card/70 px-[2vw] py-[3vh]">
            <div className="font-mono text-[1.1vw] tracking-[0.22em] text-muted uppercase">Two years at the going rate</div>
            <div className="mt-[1.5vh] font-display font-black text-[3.4vw] text-muted line-through decoration-[#f59e0b]/70">
              {OFFER.twoYearAnchor}
            </div>
            <div className="mt-[0.6vh] font-mono text-[1.1vw] tracking-[0.18em] text-muted uppercase">
              {OFFER.annualRate}/yr × 2
            </div>
          </div>
          <div className="rounded-2xl border border-primary/60 bg-primary/10 px-[2vw] py-[3vh]">
            <div className="font-mono text-[1.1vw] tracking-[0.22em] text-muted uppercase">Lock in today — two full years</div>
            <div className="mt-[1.5vh] font-display font-black text-[3.4vw] text-primary">
              {OFFER.twoYearPrice}
            </div>
            <div className="mt-[0.6vh] font-mono text-[1.1vw] tracking-[0.18em] text-muted uppercase">
              one-time
            </div>
          </div>
        </div>
        <p className="mt-[4vh] text-[1.9vw] text-muted max-w-[56vw] [text-wrap:pretty]">
          That's the going rate twice over. Locking in today is one payment of {OFFER.twoYearPrice} that covers both years — no renewals, no rebills.
        </p>
      </div>
    </Slide>
  );
}
