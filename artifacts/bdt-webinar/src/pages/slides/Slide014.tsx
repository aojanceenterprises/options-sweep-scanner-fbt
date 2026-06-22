import { Slide } from "@/components/kit";
import benPhoto from "@assets/BEN_LOSIER_1782155452647.png";

export default function Slide014() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1.3fr_1fr] gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5.5vw] tracking-tight text-text">Hi, I'm Ben</h1>
          <div className="mt-[3vh] text-[2.3vw] text-muted max-w-[34vw] [text-wrap:pretty]">Ben Losier — founder of the Big Dipper system and FindBetterTrades.com. Your guide for the next few minutes.</div>
        </div>
        <div className="aspect-square w-full rounded-2xl overflow-hidden border border-white/10 ring-1 ring-primary/20 shadow-[0_0_60px_rgba(34,211,238,0.15)]">
          <img src={benPhoto} alt="Ben Losier, founder of FindBetterTrades" className="w-full h-full object-cover" />
        </div>
      </div>
    </Slide>
  );
}
