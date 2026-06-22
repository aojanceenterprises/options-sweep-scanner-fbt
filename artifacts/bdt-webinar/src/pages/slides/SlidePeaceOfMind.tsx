import { Slide, Kicker } from "@/components/kit";

export default function SlidePeaceOfMind() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">PEACE OF MIND</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Set the price once. Forget it for two years.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">No renewal reminders, no rate hikes to track — just the dashboard, working.</p>
      </div>
    </Slide>
  );
}
