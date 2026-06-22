import { Slide, Kicker } from "@/components/kit";

export default function SlideNotFeatures() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">LET'S BE CLEAR</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">It doesn't unlock a single extra feature.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Everything you saw today is in the free version. The upgrade does exactly one thing — it locks your price.</p>
      </div>
    </Slide>
  );
}
