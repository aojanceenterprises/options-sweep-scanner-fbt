import { Slide, Kicker, TradeCard } from "@/components/kit";

export default function Slide081() {
  return (
    <Slide>
      <Kicker>THE BODY · 081</Kicker>
      <div className="flex-1 grid grid-cols-[1fr_1.1fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">SHOP (retail / e-com): April 4 → April 7</h1>
          <div className="mt-[3vh] inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] tracking-[0.2em] text-muted">
            <span className="w-[1.1vw] h-[1.1vw] rounded-full bg-muted" />BACKTESTED
          </div>
        </div>
        <TradeCard ticker="SHOP" sector="Retail · E-com" dates="Apr 4 → Apr 7, 2025" sharePct="+4%" live={false} />
      </div>
    </Slide>
  );
}
