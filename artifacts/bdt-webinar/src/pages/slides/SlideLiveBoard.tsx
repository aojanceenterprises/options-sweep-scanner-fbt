import { Slide } from "@/components/kit";
import liveGif from "@assets/giffs_1782316575434.gif";

export default function SlideLiveBoard() {
  return (
    <Slide>
      <div className="flex-1 flex flex-col items-center justify-center gap-[3.5vh]">
        <div className="text-center">
          <div className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-accent mb-[1.8vh]">
            LIVE · IN REAL TIME
          </div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
            The setups board, live.
          </h1>
        </div>
        <div
          className="w-full max-w-[76vw] rounded-2xl overflow-hidden"
          style={{
            border: "1px solid rgba(34,211,238,0.35)",
            boxShadow: "0 0 70px rgba(34,211,238,0.2)",
          }}
        >
          <img
            src={liveGif}
            alt="Big Dipper setups board — updating live"
            className="w-full block"
          />
        </div>
      </div>
    </Slide>
  );
}
