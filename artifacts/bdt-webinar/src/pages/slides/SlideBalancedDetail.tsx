import { Slide } from "@/components/kit";
import optionImg from "@assets/image_1782310515712.png";

export default function SlideBalancedDetail() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1.1fr_1fr] gap-[5vw] items-center">
        <div className="flex flex-col items-center">
          <img
            src={optionImg}
            alt="BDT Option card — XLU $45 Call"
            className="w-full max-w-[44vw] rounded-2xl block"
            style={{ border: "1px solid rgba(245,158,11,0.4)", boxShadow: "0 0 50px rgba(245,158,11,0.15)" }}
          />
        </div>
        <div className="space-y-[3vh]">
          <div className="font-mono text-[1vw] tracking-[0.3em] text-muted uppercase">The Option Card</div>
          <div className="space-y-[2.5vh]">
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">Entry</div>
              <div className="font-display font-black text-[4.5vw] leading-none text-text">$0.67</div>
            </div>
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">Now</div>
              <div className="font-display font-black text-[4.5vw] leading-none" style={{ color: "#4ade80" }}>~$1.08</div>
            </div>
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">At Target</div>
              <div className="font-display font-black text-[4.5vw] leading-none text-amber-400">~+36.7%</div>
            </div>
          </div>
          <p className="text-[1.8vw] text-muted pt-[1vh]">Defined risk. You can only lose the premium you paid.</p>
        </div>
      </div>
    </Slide>
  );
}
