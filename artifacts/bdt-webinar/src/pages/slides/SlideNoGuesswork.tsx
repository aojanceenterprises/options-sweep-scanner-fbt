import { Slide, Kicker } from "@/components/kit";

export default function SlideNoGuesswork() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">NO GUESSWORK</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">The guesswork is gone.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Quality stock, deep dip, confirmed rip, win-rate tier — the dashboard checks all four. You just take the signal.</p>
      </div>
    </Slide>
  );
}
