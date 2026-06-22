import { Slide, Kicker, ProofChart } from "@/components/kit";

export default function Slide040() {
  return (
    <Slide>
      <Kicker>THE BODY · 040</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.6vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">...and it drops another 20%</h1>
          
        </div>
        <div className="rounded-2xl bg-card border border-white/10 p-[3vh]">
          <div className="font-mono text-[1.3vw] tracking-[0.25em] text-muted mb-[2vh]">DOWN ANOTHER 20%</div>
          <ProofChart variant="knife" className="w-full h-[42vh]" />
        </div>
      </div>
    </Slide>
  );
}
