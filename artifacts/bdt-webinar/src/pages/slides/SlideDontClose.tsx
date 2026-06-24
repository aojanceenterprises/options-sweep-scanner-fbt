import { Slide, Kicker } from "@/components/kit";

export default function SlideDontClose() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">YOU'RE IN</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          That's yours now — 30 days, free, just like I promised.
        </h1>
        <p className="mt-[3.5vh] text-[2.4vw] text-muted max-w-[52vw] [text-wrap:pretty]">
          Nothing to pay today. But don't close that next page yet — I want to be straight with you about what happens after day 30.
        </p>
      </div>
    </Slide>
  );
}
