import { Slide } from "@/components/kit";

export default function SlideLifetimeUrgency() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Lifetime lives on that same page
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[50vw] [text-wrap:pretty]">
          If you skip past it now, you may not see this offer again.
        </p>
      </div>
    </Slide>
  );
}
