import { Slide, Kicker } from "@/components/kit";

export default function SlideLifetimeHint() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">AND ONE MORE THING</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Two years is just where you start.
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[56vw] [text-wrap:pretty]">
          Once you're in, there's a path to lock in lifetime access — and to step up to VIP for the Little Dipper signals. All of it starts here, with the two years.
        </p>
      </div>
    </Slide>
  );
}
