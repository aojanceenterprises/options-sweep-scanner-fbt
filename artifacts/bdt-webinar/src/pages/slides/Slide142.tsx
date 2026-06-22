import { Slide } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function Slide142() {
  return (
    <Slide showClaim pad={false} showDipper={false} className="justify-center px-[6vw] py-[3vh]">
      <div className="w-full flex flex-col items-center text-center">
        <div className="font-mono text-[1.15vw] font-bold tracking-[0.4em] uppercase text-primary mb-[1.2vh]">
          Trade the Dip. Ride the Rip.
        </div>
        <h1
          className="font-display font-black text-[4.4vw] leading-[0.98] tracking-tight text-text [text-wrap:balance]"
          style={{ textShadow: "0 0 60px rgba(34,211,238,0.35)" }}
        >
          Claim your <span className="text-primary">free access</span> now
        </h1>

        <div className="mt-[5vh] w-full max-w-[62vw] grid grid-cols-3 gap-[1.6vw]">
          <div className="rounded-2xl border border-primary/60 bg-primary/10 px-[1.5vw] py-[2.8vh]">
            <div className="font-mono text-[1.05vw] tracking-[0.25em] text-muted uppercase">Today</div>
            <div className="mt-[1.2vh] font-display font-black text-[2.8vw] text-primary">{OFFER.freeLabel}</div>
          </div>
          <div className="rounded-2xl border border-white/12 bg-card/70 px-[1.5vw] py-[2.8vh]">
            <div className="font-mono text-[1.05vw] tracking-[0.25em] text-muted uppercase">Lock in 2 yrs</div>
            <div className="mt-[1.2vh] font-display font-black text-[2.8vw] text-text">{OFFER.twoYearPrice}</div>
          </div>
          <div className="rounded-2xl border border-accent/50 bg-card/70 px-[1.5vw] py-[2.8vh]">
            <div className="font-mono text-[1.05vw] tracking-[0.25em] text-muted uppercase">Lifetime</div>
            <div className="mt-[1.2vh] font-display font-black text-[2.8vw] text-accent">{OFFER.lifetimePrice}</div>
          </div>
        </div>

        <div
          className="mt-[5vh] inline-flex items-center gap-[1vw] rounded-full bg-primary px-[3vw] py-[1.6vh] font-display font-black text-[2vw] text-bg"
          style={{ boxShadow: "0 0 60px rgba(34,211,238,0.5)" }}
        >
          CLAIM FREE ACCESS <span>→</span>
        </div>
        <div className="mt-[2.2vh] font-mono text-[1.7vw] tracking-[0.12em] text-primary">{OFFER.url}</div>
      </div>
    </Slide>
  );
}
