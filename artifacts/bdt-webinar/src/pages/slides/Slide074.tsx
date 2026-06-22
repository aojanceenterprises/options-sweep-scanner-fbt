import { Slide, Kicker, SignalCard } from "@/components/kit";

export default function Slide074() {
  return (
    <Slide>
      <Kicker>THE BODY · 074</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Big Dipper = the standard signal</h1>
          <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[34vw] [text-wrap:pretty]">The standard, everyday signal.</div>
        </div>
        <SignalCard kind="big">
          
        </SignalCard>
      </div>
    </Slide>
  );
}
