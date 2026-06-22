import { Slide, Kicker } from "@/components/kit";

export default function Slide133() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">DO THIS NOW</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5.6vw] leading-[1.02] tracking-tight text-text [text-wrap:balance]">
          Step 2 — Claim your free access
        </h1>
        <p className="mt-[3.5vh] text-[2.4vw] text-muted max-w-[52vw] [text-wrap:pretty]">
          Tap it and your free access loads on the next page. That's your dashboard — it's yours.
        </p>
      </div>
    </Slide>
  );
}
