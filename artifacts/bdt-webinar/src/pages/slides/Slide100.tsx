import { Slide, Kicker, PathCard } from "@/components/kit";

export default function Slide100() {
  return (
    <Slide>
      <Kicker>THE OFFER · 100</Kicker>
      <div className="mt-[2vh]"><h1 className="font-display font-black text-[3.8vw] tracking-tight text-text max-w-[72vw] [text-wrap:balance]">One signal. Three ways to trade it. Your risk, your call.</h1></div>
      <div className="mt-auto flex gap-[2vw]">
        <PathCard name="CONSERVATIVE" hex="#22d3ee" desc="The shares. Steady and clean." />
        <PathCard name="BALANCED" hex="#f59e0b" desc="In-the-money call. Real leverage, defined risk." />
        <PathCard name="AGGRESSIVE" hex="#8b5cf6" desc="The Blitz. Max pop on the same move." highlight />
      </div>
    </Slide>
  );
}
