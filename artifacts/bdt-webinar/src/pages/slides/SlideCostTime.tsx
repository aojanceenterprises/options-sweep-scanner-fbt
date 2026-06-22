import { Slide, StatBig } from "@/components/kit";

export default function SlideCostTime() {
  return (
    <Slide>
      <div className="w-full flex flex-col items-center text-center">
        <h2 className="font-display font-bold text-[3.2vw] tracking-tight text-text mb-[1.5vh]">
          Months of tuning — one ticker at a time
        </h2>
        <StatBig value="70+" label="TICKERS, EACH TUNED ON TWO YEARS OF REAL BARS" color="#22d3ee" />
      </div>
    </Slide>
  );
}
