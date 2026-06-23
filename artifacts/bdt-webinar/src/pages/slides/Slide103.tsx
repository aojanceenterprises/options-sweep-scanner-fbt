import { Slide, PathCard } from "@/components/kit";

export default function Slide103() {
  return (
    <Slide>
      <div className="grid grid-cols-2 gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Aggressive: the BLITZ</h1>
          <div className="mt-[3vh]">
            <div className="font-mono font-black text-[6vw] leading-none text-accent">+191%</div>
            <div className="mt-[1vh] font-mono text-[1.5vw] tracking-[0.2em] text-muted">AMD · +5% MOVE → BLITZ · LIVE MAY 2026</div>
          </div>
        </div>
        <PathCard name="AGGRESSIVE" hex="#8b5cf6" desc="The Blitz. Max pop on the same move." highlight />
      </div>
    </Slide>
  );
}
