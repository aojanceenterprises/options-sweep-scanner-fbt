import { Slide, Kicker, Fill, PathCard } from "@/components/kit";

export default function Slide103() {
  return (
    <Slide>
      <Kicker>THE OFFER · 103</Kicker>
      <div className="mt-auto grid grid-cols-2 gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Aggressive: the BLITZ</h1>
          <div className="mt-[3vh]"><Fill>[ your # ]</Fill></div>
        </div>
        <PathCard name="AGGRESSIVE" hex="#8b5cf6" desc="The Blitz. Max pop on the same move." highlight />
      </div>
    </Slide>
  );
}
