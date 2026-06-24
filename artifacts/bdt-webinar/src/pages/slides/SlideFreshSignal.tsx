import { Slide } from "@/components/kit";
import aapuImg from "@assets/image_1782316508029.png";

export default function SlideFreshSignal() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.05fr] gap-[4vw] items-center">
        <div>
          <div className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-accent mb-[2vh]">
            A LIVE ENTRY
          </div>
          <h1 className="font-display font-black text-[4.2vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">
            A Big Dipper entry — the moment it fires.
          </h1>
          <div className="mt-[3vh] text-[1.9vw] text-muted [text-wrap:pretty] max-w-[34vw]">
            Entry, stop, and target marked right on the chart, with the Dip depth
            underneath. You see exactly where the snapback began.
          </div>
        </div>
        <div
          className="w-full rounded-2xl overflow-hidden"
          style={{
            border: "1px solid rgba(34,211,238,0.35)",
            boxShadow: "0 0 60px rgba(34,211,238,0.18)",
            maxHeight: "82vh",
          }}
        >
          <img
            src={aapuImg}
            alt="AAPU — Big Dipper trade entered"
            className="w-full block"
            style={{ objectFit: "cover", objectPosition: "top" }}
          />
        </div>
      </div>
    </Slide>
  );
}
