import { Slide, Kicker, ProofChart } from "@/components/kit";

export default function Slide038() {
  return (
    <Slide>
      <Kicker>THE BODY · 038</Kicker>
      <div className="mt-[2vh]">
        <h1 className="font-display font-black text-[4vw] leading-[1.05] tracking-tight text-text max-w-[70vw] [text-wrap:balance]">In the moment, a dip and a crash look IDENTICAL</h1>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-[4vw]">
        <div className="rounded-2xl bg-card border border-white/10 p-[3vh]">
          <div className="font-mono text-[1.3vw] tracking-[0.25em] text-muted mb-[2vh]">CHART A</div>
          <ProofChart variant="dip" className="w-full h-[34vh]" />
        </div>
        <div className="rounded-2xl bg-card border border-white/10 p-[3vh]">
          <div className="font-mono text-[1.3vw] tracking-[0.25em] text-muted mb-[2vh]">CHART B</div>
          <ProofChart variant="dip" className="w-full h-[34vh]" />
        </div>
      </div>
    </Slide>
  );
}
