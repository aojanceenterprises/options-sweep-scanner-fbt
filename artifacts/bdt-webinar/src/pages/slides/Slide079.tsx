import { Slide, StatBig } from "@/components/kit";

export default function Slide079() {
  return (
    <Slide>
      <div className="w-full flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[4.2vw] leading-[1.05] tracking-tight text-text max-w-[70vw] mx-auto [text-wrap:balance]">One day later — target. Shares +5%.</h1>
        <div className="mt-[4vh] flex items-end gap-[5vw]">
          <div>
            <div className="font-mono text-[1.4vw] tracking-[0.25em] text-muted">AMD · SHARES</div>
            <StatBig value="+5%" color="#22c55e" />
          </div>
          <div className="pb-[2.5vh]">
            <div className="font-mono text-[1.4vw] tracking-[0.25em] text-accent mb-[1vh]">STANDARD OPTION</div>
            <div className="font-mono font-black text-[7vw] leading-none text-accent">+16%</div>
          </div>
        </div>
        <div className="mt-[3vh] font-mono text-[1.6vw] text-muted">Apr 7 → Apr 8, 2025</div>
      </div>
    </Slide>
  );
}
