import { Slide, Kicker } from "@/components/kit";

export default function SlideTheCrowd() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">EARLY, NOT LATE</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">You'll see the dip before the crowd piles in.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">By the time it's a headline, the move is half over. The dashboard catches the loaded dip early.</p>
      </div>
    </Slide>
  );
}
