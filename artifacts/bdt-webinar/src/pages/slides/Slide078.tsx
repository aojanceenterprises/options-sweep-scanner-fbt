import { Slide, Kicker, ProofChart } from "@/components/kit";

export default function Slide078() {
  return (
    <Slide>
      <Kicker>THE BODY · 078</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.6vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">AMD: deep dip, signal fires April 7</h1>
          <div className="mt-[3vh] flex items-center gap-[2vw]">
            <span className="inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] text-primary"><span className="w-[1.2vw] h-[1.2vw] rounded-full bg-primary" />ENTRY</span>
            <span className="inline-flex items-center gap-[0.8vw] font-mono text-[1.5vw] text-green"><span className="w-[1.2vw] h-[1.2vw] rounded-full bg-green" />TARGET</span>
          </div>
          
        </div>
        <div className="rounded-2xl bg-card border border-white/10 p-[3vh]">
          <div className="font-mono text-[1.6vw] font-black text-text mb-[2vh]">AMD</div>
          <ProofChart variant="snapback" className="w-full h-[42vh]" />
        </div>
      </div>
    </Slide>
  );
}
