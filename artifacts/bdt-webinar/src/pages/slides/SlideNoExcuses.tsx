import { Slide } from "@/components/kit";

export default function SlideNoExcuses() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">No more reasons to wait.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Just you, the dashboard, and the next dip.</p>
      </div>
    </Slide>
  );
}
