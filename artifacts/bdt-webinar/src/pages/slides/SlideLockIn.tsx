import { Slide, Kicker } from "@/components/kit";

export default function SlideLockIn() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">ONE HONEST THING</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          So I went ahead and built you an upgrade
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">
          Live market data and the servers behind this cost real money every month — so I can't keep free access open forever. So I built the early group one option: a way to lock it in at today's rate. If I were in your seat, I'd take it.
        </p>
      </div>
    </Slide>
  );
}
