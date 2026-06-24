import { Slide } from "@/components/kit";
import setupImg from "@assets/image_1782310490316.png";

export default function SlideConservativeDetail() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1.1fr_1fr] gap-[5vw] items-center">
        <div className="flex flex-col items-center">
          <img
            src={setupImg}
            alt="BDT Setup card — XLU shares"
            className="w-full max-w-[44vw] rounded-2xl block"
            style={{ border: "1px solid rgba(34,211,238,0.35)", boxShadow: "0 0 50px rgba(34,211,238,0.18)" }}
          />
        </div>
        <div className="space-y-[3vh]">
          <div className="font-mono text-[1vw] tracking-[0.3em] text-muted uppercase">The Setup Card</div>
          <div className="space-y-[2.5vh]">
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">Entry</div>
              <div className="font-display font-black text-[4.5vw] leading-none text-text">$44.81</div>
            </div>
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">Take Profit</div>
              <div className="font-display font-black text-[4.5vw] leading-none" style={{ color: "#4ade80" }}>$45.8854</div>
            </div>
            <div>
              <div className="font-mono text-[0.9vw] tracking-[0.2em] text-muted uppercase mb-[0.5vh]">Stop Loss</div>
              <div className="font-display font-black text-[4.5vw] leading-none" style={{ color: "#f87171" }}>$42.1214</div>
            </div>
          </div>
          <p className="text-[1.8vw] text-muted pt-[1vh]">No charts to watch. No decisions mid-trade. Pre-calculated.</p>
        </div>
      </div>
    </Slide>
  );
}
