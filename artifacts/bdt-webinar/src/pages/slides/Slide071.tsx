import { Slide, Kicker, TierRow } from "@/components/kit";

export default function Slide071() {
  return (
    <Slide>
      <Kicker>THE BODY · 071</Kicker>
      <div className="mt-auto flex items-end gap-[3vw]">
        <span className="font-mono font-black text-[14vw] leading-[0.8] text-primary">4</span>
        <h1 className="font-display font-black text-[4.6vw] leading-[1.05] tracking-tight text-text max-w-[52vw] pb-[1.5vh] [text-wrap:balance]">It clears our win-rate tier filter</h1>
      </div>
      <div className="mt-[5vh]"><TierRow /></div>
    </Slide>
  );
}
