import { Slide, Kicker, DipGauge, SignalCard } from "@/components/kit";

export default function Slide091() {
  return (
    <Slide>
      <Kicker>THE BODY · 091</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">The dashboard just saw a loaded dip</h1>
          <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[34vw] [text-wrap:pretty]">Headlines screamed panic. The dashboard saw a loaded dip.</div>
        </div>
        <SignalCard kind="big">
          <div className="mt-[2.5vh]"><DipGauge level={92} activeIndex={4} showZones={false} /></div>
        </SignalCard>
      </div>
    </Slide>
  );
}
