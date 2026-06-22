import { Slide, Kicker, Fill } from "@/components/kit";

export default function SlideCompare() {
  return (
    <Slide pad={false} className="justify-center px-[6vw]">
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center w-full">
        <Kicker color="text-primary">STACK IT UP</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[4.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
          What people pay for the pieces
        </h1>
        <div className="mt-[5vh] w-full max-w-[62vw] flex flex-col gap-[2vh]">
          <div className="flex items-center justify-between rounded-xl bg-card/70 border border-white/10 px-[2.4vw] py-[2vh]">
            <span className="text-[1.9vw] text-text">A stock scanner</span>
            <span className="font-mono text-[1.7vw]"><Fill>$100+/mo?</Fill></span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-card/70 border border-white/10 px-[2.4vw] py-[2vh]">
            <span className="text-[1.9vw] text-text">A real-time alerts service</span>
            <span className="font-mono text-[1.7vw]"><Fill>$200+/mo?</Fill></span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-card/70 border border-white/10 px-[2.4vw] py-[2vh]">
            <span className="text-[1.9vw] text-text">A live trading room</span>
            <span className="font-mono text-[1.7vw]"><Fill>$500+/mo?</Fill></span>
          </div>
        </div>
        <p className="mt-[4vh] text-[2vw] text-muted max-w-[54vw] [text-wrap:pretty]">
          …and you'd still be doing the work yourself. Big Dipper rolls all three into one — and does the watching for you.
        </p>
      </div>
    </Slide>
  );
}
