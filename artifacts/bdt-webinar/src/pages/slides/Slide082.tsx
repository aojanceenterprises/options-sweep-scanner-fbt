import { Slide, TradeCard } from "@/components/kit";

export default function Slide082() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.1fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">AAPL: dip April 7 → target April 8</h1>
          <div className="mt-[3vh] inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] tracking-[0.2em] text-muted">
            <span className="w-[1.1vw] h-[1.1vw] rounded-full bg-muted" />BACKTESTED
          </div>
        </div>
        <TradeCard ticker="AAPL" sector="Big Tech" dates="Apr 7 → Apr 8, 2025" sharePct="+4%" live={false} variant="standard" stdOption="+14%" />
      </div>
    </Slide>
  );
}
