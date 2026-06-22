import { Slide, Kicker } from "@/components/kit";

export default function SlideWhileYouLive() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">ON AUTOPILOT</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">It works while you live your life.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Day job, school run, the gym — it keeps scanning. You only look when it pings.</p>
      </div>
    </Slide>
  );
}
