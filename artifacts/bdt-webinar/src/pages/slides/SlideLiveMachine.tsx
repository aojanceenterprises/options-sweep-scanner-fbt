import { Slide, Kicker } from "@/components/kit";

export default function SlideLiveMachine() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">WHAT THIS ACTUALLY IS</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">This isn't a course. It's a live machine.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">No videos to grind through, no homework. It runs every market day — you just read the signal.</p>
      </div>
    </Slide>
  );
}
