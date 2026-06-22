import { Slide, Kicker } from "@/components/kit";

export default function SlideBuyBackTime() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">WHAT YOU'RE REALLY GETTING</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">You're not buying software.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">You're buying back your time — and the confidence to act when everyone else freezes.</p>
      </div>
    </Slide>
  );
}
