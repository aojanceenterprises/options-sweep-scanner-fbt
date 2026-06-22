import { Slide, Kicker } from "@/components/kit";

export default function SlideLifetimeIntro() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">AND ONE LAST OPTION</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5.4vw] leading-[1.02] tracking-tight text-text [text-wrap:balance]">
          Want it for life?
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[50vw] [text-wrap:pretty]">
          A few people never want to think about renewing again. So there's a Lifetime option.
        </p>
      </div>
    </Slide>
  );
}
