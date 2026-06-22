import { Slide, Kicker } from "@/components/kit";

export default function SlideDontOverthink() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">YOUR MOVE</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Don't overthink it. The link's in the chat.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Free to start. Two minutes to set up. Your move.</p>
      </div>
    </Slide>
  );
}
