import { Slide, PathCard } from "@/components/kit";

export default function Slide102() {
  return (
    <Slide>
      <div className="grid grid-cols-2 gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Balanced: an in-the-money call</h1>
          <p className="mt-[3vh] text-[2.1vw] text-muted max-w-[32vw] [text-wrap:pretty]">A call that's already in-the-money — real leverage on the same move, with defined, limited risk.</p>
        </div>
        <PathCard name="BALANCED" hex="#f59e0b" desc="An in-the-money call. Real leverage, defined risk." highlight />
      </div>
    </Slide>
  );
}
