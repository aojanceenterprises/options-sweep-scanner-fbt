import { Slide, Kicker, ProofChart } from "@/components/kit";

export default function Slide003() {
  return (
    <Slide>
      <Kicker>THE LEAD · 003</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.6vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Let me show you something</h1>
          <div className="mt-[3vh] text-[2.2vw] text-muted max-w-[34vw] space-y-[1vh]">
          <p>AMD. April 2025.</p>
        </div>
        </div>
        <div className="rounded-2xl bg-card border border-white/10 p-[3vh]">
          <div className="font-mono text-[1.3vw] tracking-[0.25em] text-muted mb-[2vh]">AMD · APR 2025</div>
          <ProofChart variant="crash" className="w-full h-[42vh]" />
        </div>
      </div>
    </Slide>
  );
}
