import { Slide, Fill } from "@/components/kit";

export default function Slide014() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1.3fr_1fr] gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5.5vw] tracking-tight text-text">Hi, I'm Ben</h1>
          <div className="mt-[3vh] text-[2.3vw] text-muted max-w-[34vw] [text-wrap:pretty]">Ben Losier — founder of the Big Dipper system and FindBetterTrades.com. Your guide for the next few minutes.</div>
        </div>
        <div className="aspect-[3/4] w-full rounded-2xl bg-card border border-white/10 flex items-center justify-center">
          <Fill>[ Ben's photo ]</Fill>
        </div>
      </div>
    </Slide>
  );
}
