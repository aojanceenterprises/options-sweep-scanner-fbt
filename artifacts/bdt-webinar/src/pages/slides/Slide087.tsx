import { Slide, Kicker, TradeCard } from "@/components/kit";

export default function Slide087() {
  return (
    <Slide>
      <Kicker>THE BODY · 087</Kicker>
      <div className="flex-1 grid grid-cols-[1fr_1.1fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">AMD again, LIVE: May 19 → May 20</h1>
          <div className="mt-[3vh] inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] tracking-[0.2em] text-green">
            <span className="w-[1.1vw] h-[1.1vw] rounded-full bg-green" />LIVE TRADE
          </div>
        </div>
        <TradeCard ticker="AMD" sector="AI · Semis" dates="May 19 → May 20 · under 24h" sharePct="+5%" live={true} />
      </div>
    </Slide>
  );
}
