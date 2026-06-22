import { Slide, Kicker } from "@/components/kit";

export default function SlideThirtyDays() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">30 DAYS FROM NOW</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Picture 30 days from now.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">A red morning hits. Everyone's panicking. Your dashboard just lit a loaded dip starting to rip — and you already know your entry, your stop, your target.</p>
      </div>
    </Slide>
  );
}
