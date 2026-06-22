import { Slide, Kicker, SignalCard } from "@/components/kit";

export default function Slide075() {
  return (
    <Slide>
      <Kicker>THE BODY · 075</Kicker>
      <div className="flex-1 grid grid-cols-2 gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">You get the ticker, entry, stop, and targets — instantly</h1>
        </div>
        <SignalCard kind="big" ticker="TICKER">
          <div className="mt-[2.5vh] space-y-[1.4vh]">
            <div className="flex justify-between font-mono text-[1.7vw]"><span className="text-muted">ENTRY</span><span className="text-text">— delivered instantly</span></div>
            <div className="flex justify-between font-mono text-[1.7vw]"><span className="text-muted">STOP</span><span className="text-red">— defined risk</span></div>
            <div className="flex justify-between font-mono text-[1.7vw]"><span className="text-muted">TARGET</span><span className="text-green">— take profit</span></div>
          </div>
        </SignalCard>
      </div>
    </Slide>
  );
}
