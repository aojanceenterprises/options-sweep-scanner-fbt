import { Slide, Kicker, SignalCard } from "@/components/kit";

export default function Slide072() {
  return (
    <Slide>
      <Kicker>THE BODY · 072</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">When all four line up — Fast-Action Alert</h1>
          <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[34vw] [text-wrap:pretty]">All four line up. The bell rings.</div>
        </div>
        <SignalCard kind="alert">
          
        </SignalCard>
      </div>
    </Slide>
  );
}
