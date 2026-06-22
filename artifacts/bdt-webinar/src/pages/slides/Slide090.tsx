import { Slide, NewsWall } from "@/components/kit";

export default function Slide090() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.2fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">The headlines screamed panic</h1>
          <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[34vw] [text-wrap:pretty]">Every screen was red. The crowd was running for the exits.</div>
        </div>
        <NewsWall className="w-full" />
      </div>
    </Slide>
  );
}
