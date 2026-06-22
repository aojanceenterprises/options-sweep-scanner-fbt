import { Slide, Kicker, StatBig } from "@/components/kit";

export default function Slide030() {
  return (
    <Slide>
      <Kicker>THE BODY · 030</Kicker>
      <div className="mt-auto">
        <h2 className="font-display font-bold text-[3.2vw] tracking-tight text-text mb-[4vh]">7 years. Thousands of traders through my systems.</h2>
        <div className="flex items-end gap-[6vw]">
          <StatBig value="7" unit="yrs" label="TRADING THE DIP" color="#22d3ee" />
          <StatBig value="1,000s" label="TRADERS THROUGH MY SYSTEMS" color="#f59e0b" />
        </div>
      </div>
    </Slide>
  );
}
