import { Slide, Kicker } from "@/components/kit";

export default function SlideFreeIsEnough() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">EITHER WAY</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">And if you only want the free version?</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Take it. We're good. The upgrade is optional — free is genuinely free, no pressure either way.</p>
      </div>
    </Slide>
  );
}
