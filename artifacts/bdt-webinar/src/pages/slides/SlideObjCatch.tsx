import { Slide } from "@/components/kit";

export default function SlideObjCatch() {
  return (
    <Slide>
      <div className="max-w-[78vw] mx-auto flex flex-col items-center text-center">
        <div className="font-mono text-[1.3vw] font-bold tracking-[0.3em] uppercase text-accent">You're thinking…</div>
        <div className="mt-[2.5vh] font-display text-[3vw] italic text-muted [text-wrap:balance]">"Okay… so what's the catch?"</div>
        <h1 className="mt-[4vh] font-display font-black text-[5.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">No card. Full access. 30 days free.</h1>
        <p className="mt-[3.5vh] text-[2.2vw] text-muted max-w-[56vw] [text-wrap:pretty]">The honest catch: after 30 days it locks unless you keep it — and trading always carries risk, no system wins every time.</p>
      </div>
    </Slide>
  );
}
