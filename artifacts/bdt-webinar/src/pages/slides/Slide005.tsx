import { Slide, Kicker, SignalCard } from "@/components/kit";

export default function Slide005() {
  return (
    <Slide>
      <Kicker>THE LEAD · 005</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">While everyone panicked... my dashboard did THIS</h1>
          <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[34vw] [text-wrap:pretty]">The dip fires. The rip confirms.</div>
        </div>
        <SignalCard kind="big" ticker="AMD">
          
        </SignalCard>
      </div>
    </Slide>
  );
}
