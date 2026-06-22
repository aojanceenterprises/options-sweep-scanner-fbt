import { Slide, Kicker, ProofChart } from "@/components/kit";

export default function Slide039() {
  return (
    <Slide>
      <Kicker>THE BODY · 039</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.6vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">You buy a stock down 8%...</h1>
          
        </div>
        <div className="rounded-2xl bg-card border border-white/10 p-[3vh]">
          <div className="font-mono text-[1.3vw] tracking-[0.25em] text-muted mb-[2vh]">DOWN 8%</div>
          <ProofChart variant="dip" className="w-full h-[42vh]" />
        </div>
      </div>
    </Slide>
  );
}
