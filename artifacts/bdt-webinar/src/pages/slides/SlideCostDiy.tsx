import { Slide } from "@/components/kit";

export default function SlideCostDiy() {
  return (
    <Slide>
      <div className="max-w-[82vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[4.8vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Build this yourself? Thousands of dollars — and years.
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[52vw] [text-wrap:pretty]">
          The data. The coding. The testing. The screens. Most traders never get there. You don't have to.
        </p>
      </div>
    </Slide>
  );
}
