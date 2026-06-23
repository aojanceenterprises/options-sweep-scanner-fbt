import { Slide, Kicker } from "@/components/kit";

export default function SlideLinkComing() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">HEADS UP</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5.4vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          In a few seconds, I'm dropping the link.
        </h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">
          Before I do — there's one rule that matters more than anything else I'll say today.
        </p>
      </div>
    </Slide>
  );
}
