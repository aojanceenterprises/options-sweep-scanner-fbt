import { Slide } from "@/components/kit";

export default function SlideUpgradeUrgency() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          This may be the only page where you see this price
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[50vw] [text-wrap:pretty]">
          Leave without claiming it, and you'd likely pay the going rate the next time.
        </p>
      </div>
    </Slide>
  );
}
