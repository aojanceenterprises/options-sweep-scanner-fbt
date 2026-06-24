import { Slide } from "@/components/kit";

export default function Slide102() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1fr] gap-[6vw] items-center">
        <div>
          <div className="inline-flex items-center px-[1.4vw] py-[0.6vh] rounded-full mb-[3vh]" style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.35)" }}>
            <span className="font-mono text-[1vw] tracking-[0.3em] text-amber-400 uppercase">Balanced · Track 2</span>
          </div>
          <h1 className="font-display font-black text-[5.5vw] leading-[1.0] tracking-tight text-text">Same alert. Stock up 0.78%. Option up 61%.</h1>
          <p className="mt-[4vh] text-[2.2vw] text-muted max-w-[32vw] [text-wrap:pretty]">Instead of the stock, you buy an in-the-money call. The leverage amplifies every move.</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-[1.5vh]">
          <div className="font-mono text-[1vw] tracking-[0.3em] text-muted uppercase">Option P&amp;L so far</div>
          <div className="font-display font-black leading-none" style={{ fontSize: "9vw", color: "#4ade80" }}>+61%</div>
          <div className="font-mono text-[1.5vw] text-muted">while the stock is only up +0.78%</div>
        </div>
      </div>
    </Slide>
  );
}
