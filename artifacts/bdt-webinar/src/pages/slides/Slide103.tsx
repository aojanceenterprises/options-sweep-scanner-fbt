import { Slide } from "@/components/kit";
import blitzImg from "@assets/image_1782310527020.png";

export default function Slide103() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1fr] gap-[4vw] items-center">
        <div>
          <div className="inline-flex items-center px-[1.4vw] py-[0.6vh] rounded-full mb-[2.5vh]" style={{ background: "rgba(139,92,246,0.1)", border: "1px solid rgba(139,92,246,0.35)" }}>
            <span className="font-mono text-[1vw] tracking-[0.3em] text-violet-400 uppercase">Aggressive · The BLITZ</span>
          </div>
          <h1 className="font-display font-black text-[4.5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Short fuse. Max pop. Already up 15% in days.</h1>
          <div className="mt-[3vh] space-y-[2vh] text-[2vw] text-muted max-w-[34vw] [text-wrap:pretty]">
            <p>Same XLU alert — but this time you take the <span className="text-text font-semibold">short-dated BLITZ</span>: the XLU $45 Call expiring July 3. Only 9 days out.</p>
            <p>Entry around <span className="text-text font-semibold">$1.20</span>. Already at <span className="font-semibold" style={{ color: "#4ade80" }}>$1.38</span> — <span className="font-black" style={{ color: "#4ade80" }}>+15.2%</span> in a matter of days.</p>
            <p>High risk, high reward. Cut loss at $0.60 (−50%). This play is for when the move is fast and you want maximum leverage on it.</p>
          </div>
        </div>
        <div className="flex flex-col items-center">
          <img
            src={blitzImg}
            alt="BDT Blitz — XLU $45 Call +15.2%"
            className="w-full max-w-[36vw] rounded-2xl block"
            style={{ border: "1px solid rgba(139,92,246,0.3)", boxShadow: "0 0 40px rgba(139,92,246,0.15)" }}
          />
          <p className="mt-[2vh] font-mono text-[1.05vw] tracking-[0.2em] text-muted uppercase">Entry ~$1.20 · Now ~$1.38 · 9 days left</p>
        </div>
      </div>
    </Slide>
  );
}
