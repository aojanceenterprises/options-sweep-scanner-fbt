import { Slide, Kicker, PathCard } from "@/components/kit";

export default function Slide101() {
  return (
    <Slide>
      <Kicker>THE OFFER · 101</Kicker>
      <div className="mt-auto grid grid-cols-2 gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Conservative: the shares</h1>
          
        </div>
        <PathCard name="CONSERVATIVE" hex="#22d3ee" desc="The shares. Steady, simple, clean." highlight />
      </div>
    </Slide>
  );
}
