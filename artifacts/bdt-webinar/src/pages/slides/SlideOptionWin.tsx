import { Slide } from "@/components/kit";
import amzuImg from "@assets/image_1782316451888.png";

export default function SlideOptionWin() {
  return (
    <Slide>
      <div className="flex-1 flex flex-col items-center justify-center gap-[4vh]">
        <div className="text-center">
          <div className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-accent mb-[2vh]">
            ONE SIGNAL · TWO WAYS PAID
          </div>
          <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">
            Shares booked <span className="text-accent">+4.8%</span>. The call did{" "}
            <span className="text-primary">+47.5%</span>.
          </h1>
        </div>
        <div
          className="w-full max-w-[70vw] rounded-2xl overflow-hidden"
          style={{
            border: "1px solid rgba(34,211,238,0.35)",
            boxShadow: "0 0 60px rgba(34,211,238,0.18)",
          }}
        >
          <img
            src={amzuImg}
            alt="AMZU trade — shares and call option"
            className="w-full block"
          />
        </div>
      </div>
    </Slide>
  );
}
