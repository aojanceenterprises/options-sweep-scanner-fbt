import { Slide } from "@/components/kit";

export default function SlideObjMiss() {
  return (
    <Slide>
      <div className="max-w-[78vw] mx-auto flex flex-col items-center text-center">
        <div className="font-mono text-[1.3vw] font-bold tracking-[0.3em] uppercase text-accent">You're thinking…</div>
        <div className="mt-[2.5vh] font-display text-[3vw] italic text-muted [text-wrap:balance]">"What if I miss the signal?"</div>
        <h1 className="mt-[4vh] font-display font-black text-[4.8vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">The alert comes to you the second a dip rips. The dashboard keeps every live setup on the board until it plays out.</h1>
      </div>
    </Slide>
  );
}
