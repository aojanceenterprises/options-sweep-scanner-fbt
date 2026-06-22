import { Slide } from "@/components/kit";

export default function SlideObjBurned() {
  return (
    <Slide>
      <div className="max-w-[78vw] mx-auto flex flex-col items-center text-center">
        <div className="font-mono text-[1.3vw] font-bold tracking-[0.3em] uppercase text-accent">You're thinking…</div>
        <div className="mt-[2.5vh] font-display text-[3vw] italic text-muted [text-wrap:balance]">"I've been burned by trading products before."</div>
        <h1 className="mt-[4vh] font-display font-black text-[4.8vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">So have I. That's why it's free to start — and why this system is built to tell you NO when a setup doesn't qualify.</h1>
      </div>
    </Slide>
  );
}
