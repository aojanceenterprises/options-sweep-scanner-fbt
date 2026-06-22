import { Slide, Fill } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideLifetimeCard() {
  return (
    <Slide showClaim pad={false} showDipper={false} className="justify-center px-[6vw] py-[3vh]">
      <div className="w-full max-w-[60vw] mx-auto flex flex-col items-center text-center">
        <div className="font-mono text-[1.3vw] font-bold tracking-[0.4em] uppercase text-accent">
          LIFETIME ACCESS
        </div>
        <h1 className="mt-[2vh] font-display font-black text-[4vw] leading-[1.02] tracking-tight text-text [text-wrap:balance]">
          One payment. Never renew again.
        </h1>
        <div
          className="mt-[3.5vh] w-full rounded-3xl border border-accent/50 bg-card/70 px-[4vw] py-[4vh]"
          style={{ boxShadow: "0 0 60px rgba(245,158,11,0.18)" }}
        >
          <div className="flex items-baseline justify-center gap-[1.5vw]">
            <span className="font-display font-black text-[6vw] leading-none text-accent">{OFFER.lifetimePrice}</span>
            <span className="text-[2vw] text-muted">one-time, forever</span>
          </div>
          <div className="mt-[3.5vh] flex flex-col gap-[1.6vh] text-left">
            <div className="flex items-center gap-[1.2vw] text-[1.9vw] text-text">
              <span className="text-accent font-bold">✓</span> Lifetime access — no renewals, ever
            </div>
            <div className="flex items-center gap-[1.2vw] text-[1.9vw] text-text">
              <span className="text-accent font-bold">✓</span> Every future upgrade included
            </div>
            <div className="flex items-center gap-[1.2vw] text-[1.9vw] text-text">
              <span className="text-accent font-bold">✓</span> Locked in at today's one-time price
            </div>
          </div>
        </div>
        <div className="mt-[2.5vh]">
          <Fill>Ben: confirm Lifetime tier &amp; price (placeholder)</Fill>
        </div>
      </div>
    </Slide>
  );
}
