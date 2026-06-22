import { Slide, Kicker, Fill } from "@/components/kit";

export default function Slide115() {
  return (
    <Slide>
      <Kicker color="text-accent">THE OFFER · 115</Kicker>
      <div className="mt-auto max-w-[76vw]">
        <div className="font-mono text-[1.6vw] font-bold tracking-[0.3em] text-accent mb-[2vh]">BONUS</div>
        <h1 className="font-display font-black text-[5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">the Blitz Options Starter</h1>
        <div className="mt-[3vh] text-[2.2vw] text-muted space-y-[1vh]">
          <p>For the aggressive trader. Value: $<Fill>[X]</Fill></p>
        </div>
      </div>
    </Slide>
  );
}
