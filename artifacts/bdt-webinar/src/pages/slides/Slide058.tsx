import { Slide, Kicker, DipGauge } from "@/components/kit";

export default function Slide058() {
  return (
    <Slide>
      <Kicker>THE BODY · 058</Kicker>
      <div className="mt-auto">
        <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text max-w-[72vw] [text-wrap:balance]">It's a single gauge</h1>
        <div className="mt-[6vh] max-w-[78vw]"><DipGauge level={92} activeIndex={4} /></div>
      </div>
    </Slide>
  );
}
