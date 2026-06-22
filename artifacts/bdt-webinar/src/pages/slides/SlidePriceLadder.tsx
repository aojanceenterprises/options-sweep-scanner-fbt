import { Slide, Kicker } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlidePriceLadder() {
  return (
    <Slide pad={false} showDipper={false} className="justify-center px-[7vw] py-[4vh]">
      <div className="w-full max-w-[72vw] mx-auto flex flex-col items-center text-center">
        <Kicker>SO HERE'S THE MATH</Kicker>
        <h1 className="mt-[2.5vh] font-display font-black text-[3.8vw] tracking-tight text-text [text-wrap:balance]">
          I wanted this to be an easy yes
        </h1>
        <div className="mt-[5vh] w-full flex flex-col gap-[2vh]">
          <div className="flex items-center justify-between rounded-2xl bg-card/70 border border-white/10 px-[3vw] py-[2.4vh]">
            <span className="text-[2.2vw] font-medium text-muted">What it's worth</span>
            <span className="font-mono text-[2.4vw] font-bold text-text">{OFFER.valueTotal}</span>
          </div>
          <div className="flex items-center justify-between rounded-2xl bg-card/70 border border-white/10 px-[3vw] py-[2.4vh]">
            <span className="text-[2.2vw] font-medium text-muted">What a year should cost</span>
            <span className="font-mono text-[2.4vw] font-bold text-muted line-through decoration-accent/70">
              {OFFER.annualAnchor}/yr
            </span>
          </div>
          <div
            className="flex items-center justify-between rounded-2xl border border-primary/60 bg-primary/10 px-[3vw] py-[2.8vh]"
            style={{ boxShadow: "0 0 50px rgba(34,211,238,0.25)" }}
          >
            <span className="font-display font-black text-[2.6vw] text-text">What you pay today</span>
            <span className="font-display font-black text-[3.4vw] text-primary">{OFFER.freeLabel}</span>
          </div>
        </div>
      </div>
    </Slide>
  );
}
