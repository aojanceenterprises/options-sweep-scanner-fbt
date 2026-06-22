import { Slide } from "@/components/kit";

export default function SlideNextDip() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">The next dip is coming.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">The only question is whether you'll watch from the sidelines — or hold the signal.</p>
      </div>
    </Slide>
  );
}
