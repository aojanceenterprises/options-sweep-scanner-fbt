import { Slide, Kicker, StatBig } from "@/components/kit";

export default function Slide119() {
  return (
    <Slide>
      <Kicker>THE OFFER · 119</Kicker>
      <div className="mt-auto">
        <h2 className="font-display font-bold text-[3.2vw] tracking-tight text-text mb-[1vh]">A dashboard like this? Easily $5,000 a year.</h2>
        <StatBig value="$5,000" unit="/yr" label="WHAT A SYSTEM LIKE THIS IS WORTH" color="#f59e0b" />
        
      </div>
    </Slide>
  );
}
