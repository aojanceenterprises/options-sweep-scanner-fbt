import { Slide } from "@/components/kit";
import blitzImg from "@assets/image_1782310527020.png";

export default function SlideAggressiveDetail() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1.1fr_1fr] gap-[5vw] items-center">
        <div className="flex flex-col items-center">
          <img
            src={blitzImg}
            alt="BDT Blitz card — XLU $45 Call 9 DTE"
            className="w-full max-w-[44vw] rounded-2xl block"
            style={{ border: "1px solid rgba(139,92,246,0.4)", boxShadow: "0 0 50px rgba(139,92,246,0.15)" }}
          />
        </div>
        <div className="space-y-[3vh]">
          <div className="font-mono text-[1vw] tracking-[0.3em] text-muted uppercase">The BLITZ Card</div>
          <div className="space-y-[2.5vh]">
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">Entry</div>
              <div className="font-display font-black text-[4.5vw] leading-none text-text">~$1.20</div>
            </div>
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">P&amp;L</div>
              <div className="font-display font-black text-[4.5vw] leading-none" style={{ color: "#4ade80" }}>+15.2%</div>
            </div>
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">Cut Loss If</div>
              <div className="font-display font-black text-[4.5vw] leading-none" style={{ color: "#f87171" }}>≤ $0.60</div>
            </div>
          </div>
          <p className="text-[1.8vw] text-muted pt-[1vh]">High risk, high reward. For aggressive traders only.</p>
        </div>
      </div>
    </Slide>
  );
}
