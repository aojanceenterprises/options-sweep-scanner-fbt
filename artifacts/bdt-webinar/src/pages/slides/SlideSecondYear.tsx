import { Slide, Kicker } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideSecondYear() {
  return (
    <Slide showClaim pad={false} className="justify-center px-[6vw]">
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center w-full">
        <Kicker color="text-accent">HERE'S WHAT I'M DOING FOR THIS GROUP</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.02] tracking-tight text-text [text-wrap:balance]">
          I'm not unlocking one year. I'm unlocking two.
        </h1>
        <div className="mt-[5vh] flex items-end justify-center gap-[3vw]">
          <div className="flex flex-col items-center">
            <div className="font-mono text-[1.3vw] tracking-[0.2em] uppercase text-muted">Normally</div>
            <div className="mt-[1vh] font-display font-black text-[3.4vw] leading-none text-muted">1 year</div>
            <div className="mt-[0.4vh] font-mono text-[1.1vw] tracking-[0.18em] uppercase text-muted">
              {OFFER.annualRate}
            </div>
          </div>
          <div className="pb-[1.6vh] font-display font-black text-[3vw] text-muted/60">→</div>
          <div className="flex flex-col items-center">
            <div className="font-mono text-[1.3vw] tracking-[0.2em] uppercase text-primary">For you, today</div>
            <div className="mt-[1vh] font-display font-black text-[4.4vw] leading-none text-primary">2 full years</div>
            <div className="mt-[0.4vh] font-mono text-[1.1vw] tracking-[0.18em] uppercase text-muted">one payment</div>
          </div>
        </div>
        <p className="mt-[5vh] text-[2vw] text-muted max-w-[58vw] [text-wrap:pretty]">
          The going rate buys one year at a time. For everyone here today, I'm adding a second year on top — two full years, one payment, locked at today's rate.
        </p>
      </div>
    </Slide>
  );
}
