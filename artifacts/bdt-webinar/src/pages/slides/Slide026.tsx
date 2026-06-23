import { Slide } from "@/components/kit";

export default function Slide026() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">The 'Blitz'</h1>
        <div className="mt-[3vh] text-[2.3vw] leading-snug text-muted max-w-[64vw] [text-wrap:pretty] space-y-[1.5vh]">
          <p>Turning a 5% stock move into <span className="font-display font-black text-accent">+191%</span>.</p>
          <p className="text-[1.5vw] text-muted/80">Real AMD signal · May 19–20, 2026 · the Blitz play.</p>
        </div>
      </div>
    </Slide>
  );
}
