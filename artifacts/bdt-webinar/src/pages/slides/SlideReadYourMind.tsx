import { Slide, Kicker } from "@/components/kit";

export default function SlideReadYourMind() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">THE PART YOU'RE NOT SAYING</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Before I give you the link — let me read your mind.</h1>
      </div>
    </Slide>
  );
}
