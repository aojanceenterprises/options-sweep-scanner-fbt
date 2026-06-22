import { Slide, Kicker, Fill } from "@/components/kit";

export default function Slide002() {
  return (
    <Slide>
      <Kicker color="text-accent">THE LEAD · 002</Kicker>
      <div className="mt-auto max-w-[70vw] rounded-2xl bg-card/80 border border-white/10 p-[5vh]">
        <h1 className="font-display font-black text-[3.6vw] tracking-tight text-text">Quick heads-up</h1>
        <div className="mt-[2.5vh] text-[1.9vw] leading-relaxed text-muted space-y-[1vh]">
          <p>Trading involves risk; you can lose money. Examples shown are real signals from our track record. Not financial advice. <Fill>[COMPLIANCE — Ben/legal to finalize wording]</Fill></p>
        </div>
      </div>
    </Slide>
  );
}
