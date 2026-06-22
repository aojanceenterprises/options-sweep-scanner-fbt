import { Slide, Kicker } from "@/components/kit";

export default function SlideStep3() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">DO THIS NOW</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Step 3 — Do NOT close that page.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Leave it open and stay with me. The next part happens right there.</p>
      </div>
    </Slide>
  );
}
