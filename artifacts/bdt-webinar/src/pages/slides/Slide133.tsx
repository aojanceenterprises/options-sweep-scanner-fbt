import { Slide, Kicker } from "@/components/kit";

export default function Slide133() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">DO THIS NOW</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5.6vw] leading-[1.02] tracking-tight text-text [text-wrap:balance]">
          Click that link right now
        </h1>
        <p className="mt-[3.5vh] text-[2.4vw] text-muted max-w-[52vw] [text-wrap:pretty]">
          Do it while we're still live — claim your free access, then keep that next page open. I've set something up for you there.
        </p>
      </div>
    </Slide>
  );
}
