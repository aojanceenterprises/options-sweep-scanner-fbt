import { Slide } from "@/components/kit";

export default function Slide101() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1fr] gap-[6vw] items-center">
        <div>
          <div className="inline-flex items-center px-[1.4vw] py-[0.6vh] rounded-full mb-[3vh]" style={{ background: "rgba(34,211,238,0.1)", border: "1px solid rgba(34,211,238,0.35)" }}>
            <span className="font-mono text-[1vw] tracking-[0.3em] text-primary uppercase">Conservative · Track 1</span>
          </div>
          <h1 className="font-display font-black text-[5.5vw] leading-[1.0] tracking-tight text-text">Buy the stock. Set it and walk away.</h1>
          <p className="mt-[4vh] text-[2.2vw] text-muted max-w-[32vw] [text-wrap:pretty]">The simplest play. The alert fires — you buy XLU at the exact entry and let the system handle the rest.</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-[2vh]">
          <div className="font-mono text-[1vw] tracking-[0.3em] text-muted uppercase">Entry Price</div>
          <div className="font-display font-black text-[9vw] leading-none text-primary">$44.81</div>
          <div className="flex gap-[3vw] mt-[1vh]">
            <div className="text-center">
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase">Target</div>
              <div className="font-display font-black text-[3.5vw] leading-tight" style={{ color: "#4ade80" }}>+2.4%</div>
            </div>
            <div className="text-center">
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase">Stop</div>
              <div className="font-display font-black text-[3.5vw] leading-tight" style={{ color: "#f87171" }}>−5.9%</div>
            </div>
          </div>
        </div>
      </div>
    </Slide>
  );
}
