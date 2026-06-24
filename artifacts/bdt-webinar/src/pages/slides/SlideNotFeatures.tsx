import { Slide, Kicker } from "@/components/kit";

export default function SlideNotFeatures() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">LET'S BE CLEAR</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">You keep everything you already have.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[56vw] [text-wrap:pretty]">Your 30 days are the full dashboard — nothing held back. The upgrade doesn't add features. It does one thing: keeps it yours after day 30, at the lowest price you'll ever see.</p>
      </div>
    </Slide>
  );
}
