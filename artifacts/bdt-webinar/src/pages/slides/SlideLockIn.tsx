import { Slide } from "@/components/kit";

export default function SlideLockIn() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[4.8vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Free today. Yours to keep — if you want it.
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[52vw] [text-wrap:pretty]">
          Access is free while we're live. On the next page you can lock it in so it never expires — for less than the going rate.
        </p>
      </div>
    </Slide>
  );
}
