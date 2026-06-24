import { Slide, Kicker } from "@/components/kit";

export default function SlideWhatsWaiting() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">ON THAT PAGE</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Here's what's actually on that page.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[56vw] [text-wrap:pretty]">Your 30-day access — already yours. And one decision that keeps it going. Let me explain it, then you decide.</p>
      </div>
    </Slide>
  );
}
