import { Slide } from "@/components/kit";
import engineImg from "@assets/image_1782316517775.png";

export default function SlideEngineConfirmed() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.1fr] gap-[4vw] items-center">
        <div>
          <div className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-accent mb-[2vh]">
            ALL FOUR · CONFIRMED
          </div>
          <h1 className="font-display font-black text-[4.2vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">
            All 4 checks clear — or it never fires.
          </h1>
          <div className="mt-[3vh] text-[1.9vw] text-muted [text-wrap:pretty] max-w-[34vw]">
            In the zone. Breaking out. Momentum rising. Closing strong. Only when every
            box is ticked does the trade lock in.
          </div>
        </div>
        <div
          className="w-full rounded-2xl overflow-hidden"
          style={{
            border: "1px solid rgba(34,211,238,0.35)",
            boxShadow: "0 0 60px rgba(34,211,238,0.18)",
          }}
        >
          <img
            src={engineImg}
            alt="BD Engine — all four conditions confirmed"
            className="w-full block"
          />
        </div>
      </div>
    </Slide>
  );
}
