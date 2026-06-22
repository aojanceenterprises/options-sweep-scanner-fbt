import { Slide, Kicker, DipGauge } from "@/components/kit";

export default function Slide059() {
  return (
    <Slide>
      <Kicker>THE BODY · 059</Kicker>
      <div className="mt-auto">
        <div className="font-display font-bold text-[2.6vw] text-muted mb-[3vh]">The five readings of the Dip</div>
        <div className="grid grid-cols-5 gap-[1.4vw]">
          <div className="rounded-xl border p-[3vh] text-center" style={{ borderColor: "#8da2be55", background: "#8da2be12" }}><div className="font-mono font-black text-[1.9vw]" style={{ color: "#8da2be" }}>NO DIP</div></div>
          <div className="rounded-xl border p-[3vh] text-center" style={{ borderColor: "#eab30855", background: "#eab30812" }}><div className="font-mono font-black text-[1.9vw]" style={{ color: "#eab308" }}>EASING</div></div>
          <div className="rounded-xl border p-[3vh] text-center" style={{ borderColor: "#f59e0b55", background: "#f59e0b12" }}><div className="font-mono font-black text-[1.9vw]" style={{ color: "#f59e0b" }}>DIPPING</div></div>
          <div className="rounded-xl border p-[3vh] text-center" style={{ borderColor: "#22c55e55", background: "#22c55e12" }}><div className="font-mono font-black text-[1.9vw]" style={{ color: "#22c55e" }}>DIP ZONE</div></div>
          <div className="rounded-xl border p-[3vh] text-center" style={{ borderColor: "#22d3ee", background: "#22d3ee1f", boxShadow: "0 0 40px #22d3ee33" }}><div className="font-mono font-black text-[1.9vw]" style={{ color: "#22d3ee" }}>DEEP DIP</div></div>
        </div>
        <div className="mt-[5vh] max-w-[78vw]"><DipGauge level={92} activeIndex={4} showZones={false} /></div>
      </div>
    </Slide>
  );
}
