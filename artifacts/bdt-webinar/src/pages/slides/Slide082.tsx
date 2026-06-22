import { Slide, Kicker, TradeCard } from "@/components/kit";

export default function Slide082() {
  return (
    <Slide>
      <Kicker>THE BODY · 082</Kicker>
      <div className="flex-1 grid grid-cols-[1fr_1.1fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">AMZU (2x Amazon): March 28 → April 2</h1>
          <div className="mt-[3vh] inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] tracking-[0.2em] text-muted">
            <span className="w-[1.1vw] h-[1.1vw] rounded-full bg-muted" />BACKTESTED
          </div>
        </div>
        <TradeCard ticker="AMZU" sector="2× Amazon" dates="Mar 28 → Apr 2, 2025" sharePct="+4.8%" live={false} />
      </div>
    </Slide>
  );
}
