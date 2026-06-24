import { Slide, Kicker } from "@/components/kit";

export default function SlideFreeIsEnough() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">NO PRESSURE</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">Want to run your 30 days first?</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[56vw] [text-wrap:pretty]">Totally fine — take the trades, see it work. Just know the locked-in price lives on this one page. Step away, and after day 30 it's the going rate.</p>
      </div>
    </Slide>
  );
}
