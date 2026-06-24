import { Slide } from "@/components/kit";

export default function Slide103() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1fr] gap-[6vw] items-center">
        <div>
          <div className="inline-flex items-center px-[1.4vw] py-[0.6vh] rounded-full mb-[3vh]" style={{ background: "rgba(139,92,246,0.1)", border: "1px solid rgba(139,92,246,0.35)" }}>
            <span className="font-mono text-[1vw] tracking-[0.3em] text-violet-400 uppercase">Aggressive · Track 3</span>
          </div>
          <h1 className="font-display font-black text-[5.5vw] leading-[1.0] tracking-tight text-text">Short fuse. Max pop.</h1>
          <p className="mt-[4vh] text-[2.2vw] text-muted max-w-[32vw] [text-wrap:pretty]">Same XLU signal — but a short-dated 9-day call for maximum leverage when the move is fast.</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-[1.5vh]">
          <div className="font-mono text-[1vw] tracking-[0.3em] text-muted uppercase">P&amp;L in days</div>
          <div className="font-display font-black leading-none" style={{ fontSize: "9vw", color: "#4ade80" }}>+15%</div>
          <div className="font-mono text-[1.5vw] text-muted">in just 9 days — still running</div>
        </div>
      </div>
    </Slide>
  );
}
