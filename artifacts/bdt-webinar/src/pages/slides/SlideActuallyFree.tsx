import { Slide, Kicker } from "@/components/kit";

export default function SlideActuallyFree() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">WHY FREE, REALLY</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Yes — actually free.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">This is the early group. I'd rather have real traders using it and spreading the word than a paywall on day one.</p>
      </div>
    </Slide>
  );
}
