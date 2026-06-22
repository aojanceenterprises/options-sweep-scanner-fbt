import { Slide, Kicker } from "@/components/kit";

export default function SlideDontClose() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">ONE MORE THING</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Once you claim it — don't close that page
        </h1>
        <p className="mt-[3.5vh] text-[2.4vw] text-muted max-w-[52vw] [text-wrap:pretty]">
          There's one optional offer waiting on the very next screen — and you'll only see it there.
        </p>
      </div>
    </Slide>
  );
}
