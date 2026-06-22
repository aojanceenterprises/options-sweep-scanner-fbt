import { Slide, Kicker, DipGauge } from "@/components/kit";

export default function Slide017() {
  return (
    <Slide>
      <Kicker>THE LEAD · 017</Kicker>
      <div className="mt-auto">
        <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text max-w-[72vw] [text-wrap:balance]">It all comes down to one number I call 'the Dip'</h1>
        <div className="mt-[6vh] max-w-[78vw]"><DipGauge level={92} activeIndex={4} /></div>
      </div>
    </Slide>
  );
}
