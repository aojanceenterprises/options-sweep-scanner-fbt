import { Slide, Kicker, Fill, StatBig } from "@/components/kit";

export default function Slide006() {
  return (
    <Slide>
      <Kicker>THE LEAD · 006</Kicker>
      <div className="mt-auto">
        <h1 className="font-display font-black text-[4.2vw] leading-[1.05] tracking-tight text-text max-w-[70vw] [text-wrap:balance]">One day later: target hit</h1>
        <div className="mt-[4vh] flex items-end gap-[5vw]">
          <div>
            <div className="font-mono text-[1.4vw] tracking-[0.25em] text-muted">AMD · SHARES</div>
            <StatBig value="+5%" color="#22c55e" />
          </div>
          <div className="pb-[2vh]">
            <div className="font-mono text-[1.4vw] tracking-[0.25em] text-accent mb-[1.5vh]">BLITZ OPTION</div>
            <Fill>[ your # ]</Fill>
          </div>
        </div>
        
      </div>
    </Slide>
  );
}
