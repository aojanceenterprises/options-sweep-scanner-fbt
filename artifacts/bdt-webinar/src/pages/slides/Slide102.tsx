import { Slide } from "@/components/kit";
import optionImg from "@assets/image_1782310515712.png";

export default function Slide102() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1fr] gap-[4vw] items-center">
        <div>
          <div className="inline-flex items-center px-[1.4vw] py-[0.6vh] rounded-full mb-[2.5vh]" style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.35)" }}>
            <span className="font-mono text-[1vw] tracking-[0.3em] text-amber-400 uppercase">Balanced · The Option</span>
          </div>
          <h1 className="font-display font-black text-[4.5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Same alert. The stock moved 0.78%. The option is up 61%.</h1>
          <div className="mt-[3vh] space-y-[2vh] text-[2vw] text-muted max-w-[34vw] [text-wrap:pretty]">
            <p>Instead of the stock, you buy the <span className="text-text font-semibold">XLU $45 Call</span>. The dashboard tells you exactly which contract to consider.</p>
            <p>Entry was <span className="text-text font-semibold">$0.67</span>. It's now trading around <span className="font-semibold" style={{ color: "#4ade80" }}>$1.08</span>. If the stock hits the target, the option projects <span className="font-semibold" style={{ color: "#4ade80" }}>~+36.7%</span>.</p>
            <p>Defined risk. You can only lose what you put in — no more.</p>
          </div>
        </div>
        <div className="flex flex-col items-center">
          <img
            src={optionImg}
            alt="BDT Option — XLU $45 Call +61.2%"
            className="w-full max-w-[36vw] rounded-2xl block"
            style={{ border: "1px solid rgba(245,158,11,0.3)", boxShadow: "0 0 40px rgba(245,158,11,0.15)" }}
          />
          <p className="mt-[2vh] font-mono text-[1.05vw] tracking-[0.2em] text-muted uppercase">Entry $0.67 · Now ~$1.08 · +61.2%</p>
        </div>
      </div>
    </Slide>
  );
}
