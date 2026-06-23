import { Slide } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideLeaveItOpen() {
  return (
    <Slide showClaim showDipper={false} pad={false} className="items-center justify-center text-center px-[5vw]">
      <div className="font-mono text-[1.6vw] font-black tracking-[0.45em] uppercase text-[#f59e0b]">
        On that page
      </div>
      <h1
        className="mt-[2.5vh] font-display font-black text-[6vw] leading-[0.95] tracking-tighter text-text [text-wrap:balance]"
        style={{ textShadow: "0 0 90px rgba(34,211,238,0.45)" }}
      >
        <span className="block">You instantly save</span>
        <span className="block text-[#22c55e]">50% or more.</span>
      </h1>
      <div className="mt-[5vh] flex items-end justify-center gap-[3vw]">
        <div className="flex flex-col items-center">
          <div className="font-mono text-[1.3vw] tracking-[0.2em] uppercase text-muted">Going rate</div>
          <div className="mt-[1vh] font-display font-black text-[3.6vw] leading-none text-muted line-through decoration-[#f59e0b]/70">
            {OFFER.annualRate}/yr
          </div>
        </div>
        <div className="pb-[1.4vh] font-display font-black text-[3vw] text-muted/60">→</div>
        <div className="flex flex-col items-center">
          <div className="font-mono text-[1.3vw] tracking-[0.2em] uppercase text-primary">On that page</div>
          <div className="mt-[1vh] font-display font-black text-[4.4vw] leading-none text-primary">
            {OFFER.twoYearPrice}
          </div>
          <div className="mt-[0.4vh] font-mono text-[1.1vw] tracking-[0.18em] uppercase text-muted">
            {OFFER.twoYearLabel} · one-time
          </div>
        </div>
      </div>
      <p className="mt-[5vh] text-[2vw] text-muted max-w-[58vw] mx-auto [text-wrap:pretty]">
        Lock in the lowest rate before the price goes up. Once the free group closes, it's{" "}
        <span className="text-text font-bold">{OFFER.annualRate} a year</span>.
      </p>
    </Slide>
  );
}
