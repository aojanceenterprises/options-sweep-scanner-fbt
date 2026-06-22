import { Slide, Kicker, StatBig } from "@/components/kit";

export default function Slide065() {
  return (
    <Slide>
      <Kicker>THE BODY · 065</Kicker>
      <div className="mt-auto">
        <h2 className="font-display font-bold text-[3.2vw] tracking-tight text-text mb-[1vh]">Every day it scans 70+ of the market's best names</h2>
        <StatBig value="70" unit="+" label="TICKERS SCANNED DAILY" color="#22d3ee" />
        
      </div>
    </Slide>
  );
}
