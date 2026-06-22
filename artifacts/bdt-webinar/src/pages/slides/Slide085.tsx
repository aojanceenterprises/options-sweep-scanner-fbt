import { Slide, Kicker, TradeCard } from "@/components/kit";

export default function Slide085() {
  return (
    <Slide>
      <Kicker>THE BODY · 085</Kicker>
      <div className="flex-1 grid grid-cols-[1fr_1.1fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">AI chips — ARM: June 9 → June 11</h1>
          <div className="mt-[3vh] inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] tracking-[0.2em] text-green">
            <span className="w-[1.1vw] h-[1.1vw] rounded-full bg-green" />LIVE TRADE
          </div>
        </div>
        <TradeCard ticker="ARM" sector="AI Chips" dates="Jun 9 → Jun 11, 2026" sharePct="+6%" live={true} />
      </div>
    </Slide>
  );
}
