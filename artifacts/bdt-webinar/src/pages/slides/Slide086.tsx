import { Slide, TradeCard } from "@/components/kit";

export default function Slide086() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.1fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">AVGO (Broadcom): June 4 — same-day</h1>
          <div className="mt-[3vh] inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] tracking-[0.2em] text-green">
            <span className="w-[1.1vw] h-[1.1vw] rounded-full bg-green" />LIVE TRADE
          </div>
        </div>
        <TradeCard ticker="AVGO" sector="AI · Semis" dates="Jun 4, 2026 · same-day" sharePct="+2.4%" live={true} blitz="+148%" />
      </div>
    </Slide>
  );
}
