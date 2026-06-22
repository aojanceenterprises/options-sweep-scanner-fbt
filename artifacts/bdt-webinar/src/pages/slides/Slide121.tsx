import { Slide, ValueRow, Fill } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function Slide121() {
  return (
    <Slide>
      <div className="w-full max-w-[72vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[4.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">Other services charge thousands for ONE of these</h1>
        <div className="mt-[5vh] w-full flex flex-col gap-[1.6vh]">
          <ValueRow label="A stock scanner, on its own" value={OFFER.competitor.scanner} />
          <ValueRow label="An alert service, on its own" value={OFFER.competitor.alerts} hex="#8b5cf6" />
          <ValueRow label="A live trading-room seat" value={OFFER.competitor.tradingRoom} hex="#f59e0b" />
        </div>
        <div className="mt-[3vh]">
          <Fill>Ben: confirm competitor comparisons</Fill>
        </div>
      </div>
    </Slide>
  );
}
