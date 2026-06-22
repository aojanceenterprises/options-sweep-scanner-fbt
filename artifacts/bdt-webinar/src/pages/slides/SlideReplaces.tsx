import { Slide, Kicker } from "@/components/kit";

export default function SlideReplaces() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">ONE TOOL</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">One tool replaces three.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">The scanner, the alert service, and the trading room — rolled into a single dashboard.</p>
      </div>
    </Slide>
  );
}
