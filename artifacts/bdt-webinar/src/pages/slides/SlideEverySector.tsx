import { Slide, Kicker } from "@/components/kit";

export default function SlideEverySector() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">ONE SCREEN</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Every sector. One screen.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">AI, semis, space, retail and more — all scanned side by side, all day long.</p>
      </div>
    </Slide>
  );
}
