import { Slide, Kicker } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideCostBuild() {
  return (
    <Slide>
      <div className="max-w-[78vw] mx-auto flex flex-col items-center text-center">
        <Kicker>SO WHY ISN'T THIS {OFFER.valueTotal}?</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5.2vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          This wasn't cheap to build
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[52vw] [text-wrap:pretty]">
          Live data. Years of market history. A strategy tested candle by candle across the entire watchlist.
        </p>
      </div>
    </Slide>
  );
}
