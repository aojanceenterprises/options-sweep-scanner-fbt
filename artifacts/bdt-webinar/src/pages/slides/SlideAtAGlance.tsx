import { Slide, Kicker } from "@/components/kit";

export default function SlideAtAGlance() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">AT A GLANCE</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">You'll always know which stocks are loaded.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">One look at the Dip meter shows you who's deep in the zone and worth watching.</p>
      </div>
    </Slide>
  );
}
