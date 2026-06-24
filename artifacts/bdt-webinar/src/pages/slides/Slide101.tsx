import { Slide } from "@/components/kit";
import setupImg from "@assets/image_1782310490316.png";

export default function Slide101() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1fr] gap-[4vw] items-center">
        <div>
          <div className="inline-flex items-center px-[1.4vw] py-[0.6vh] rounded-full mb-[2.5vh]" style={{ background: "rgba(34,211,238,0.1)", border: "1px solid rgba(34,211,238,0.35)" }}>
            <span className="font-mono text-[1vw] tracking-[0.3em] text-primary uppercase">Conservative · The Shares</span>
          </div>
          <h1 className="font-display font-black text-[4.5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Buy the stock. Set it and walk away.</h1>
          <div className="mt-[3vh] space-y-[2vh] text-[2vw] text-muted max-w-[34vw] [text-wrap:pretty]">
            <p>The alert fires. You buy <span className="text-text font-semibold">XLU at $44.81</span> — exactly where the system flagged the entry.</p>
            <p>Your take-profit is <span className="font-semibold" style={{ color: "#4ade80" }}>$45.89</span>. Your stop is <span className="font-semibold" style={{ color: "#f87171" }}>$42.12</span>. Both are pre-calculated — you don't have to think.</p>
            <p>No charts to watch. No decisions to make mid-trade. The system did the work.</p>
          </div>
        </div>
        <div className="flex flex-col items-center">
          <img
            src={setupImg}
            alt="BDT Setup — XLU entry $44.81"
            className="w-full max-w-[36vw] rounded-2xl block"
            style={{ border: "1px solid rgba(34,211,238,0.3)", boxShadow: "0 0 40px rgba(34,211,238,0.15)" }}
          />
          <p className="mt-[2vh] font-mono text-[1.05vw] tracking-[0.2em] text-muted uppercase">Live in the dashboard · Jun 18, 9:30 AM</p>
        </div>
      </div>
    </Slide>
  );
}
