import { Slide, Kicker, SignalCard } from "@/components/kit";

export default function Slide097() {
  return (
    <Slide>
      <Kicker>THE OFFER · 097</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">And there's a fresh signal loaded right now</h1>
          <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[34vw] [text-wrap:pretty]">A fresh signal is loaded right now.</div>
        </div>
        <SignalCard kind="little">
          
        </SignalCard>
      </div>
    </Slide>
  );
}
