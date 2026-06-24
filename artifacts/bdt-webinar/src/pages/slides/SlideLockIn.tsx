import { Slide, Kicker } from "@/components/kit";

export default function SlideLockIn() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">ONE HONEST THING</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          So I built you a way to keep it.
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[56vw] [text-wrap:pretty]">
          Live market data and the servers behind this cost real money every month — so after your 30 days, access isn't free. But I didn't want to just bill you. So I built this group one option: a way to keep it at today's rate. If I were in your seat, I'd take it.
        </p>
      </div>
    </Slide>
  );
}
