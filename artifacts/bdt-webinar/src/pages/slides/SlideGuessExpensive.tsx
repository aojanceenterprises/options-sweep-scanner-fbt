import { Slide, Kicker } from "@/components/kit";

export default function SlideGuessExpensive() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">THE REAL COST</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Guessing gets expensive fast.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">One falling knife can erase months of gains. A system that waits for the rip keeps you out of the worst of them.</p>
      </div>
    </Slide>
  );
}
