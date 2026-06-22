import { Slide, StatBig } from "@/components/kit";

export default function Slide018() {
  return (
    <Slide>
      <div className="w-full flex flex-col items-center text-center">
        <h2 className="font-display font-bold text-[3.2vw] tracking-tight text-text mb-[1vh]">It watches 70+ of the market's best stocks</h2>
        <StatBig value="70" unit="+" label="TICKERS WATCHED" color="#22d3ee" />
        <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[60vw] space-y-[1vh]">
          <p>Across every hot sector.</p>
        </div>
      </div>
    </Slide>
  );
}
