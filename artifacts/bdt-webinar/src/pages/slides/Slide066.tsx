import { Slide, Kicker } from "@/components/kit";

export default function Slide066() {
  return (
    <Slide>
      <Kicker>THE BODY · 066</Kicker>
      <div className="mt-auto">
        <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Across sectors: AI, semis, space, retail, and more</h1>
        <div className="mt-[5vh] flex flex-wrap gap-[1.4vw]">
          <span className="rounded-full border border-primary/40 bg-primary/10 px-[2.2vw] py-[1.4vh] font-mono text-[1.7vw] font-bold text-primary">AI</span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-[2.2vw] py-[1.4vh] font-mono text-[1.7vw] font-bold text-primary">Semiconductors</span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-[2.2vw] py-[1.4vh] font-mono text-[1.7vw] font-bold text-primary">Space</span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-[2.2vw] py-[1.4vh] font-mono text-[1.7vw] font-bold text-primary">Quantum</span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-[2.2vw] py-[1.4vh] font-mono text-[1.7vw] font-bold text-primary">Retail</span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-[2.2vw] py-[1.4vh] font-mono text-[1.7vw] font-bold text-primary">EV</span>
          <span className="rounded-full border border-accent/40 bg-accent/10 px-[2.2vw] py-[1.4vh] font-mono text-[1.7vw] font-bold text-accent">+ more</span>
        </div>
      </div>
    </Slide>
  );
}
