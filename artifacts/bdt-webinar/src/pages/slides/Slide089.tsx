import { Slide, Kicker } from "@/components/kit";

export default function Slide089() {
  return (
    <Slide>
      <Kicker>THE BODY · 089</Kicker>
      <div className="mt-auto">
        <h1 className="font-display font-black text-[3.8vw] tracking-tight text-text mb-[5vh] max-w-[70vw] [text-wrap:balance]">A sector dies → we watch → it revives → we strike</h1>
        <div className="flex items-center gap-[1.5vw]">
          <span className="rounded-xl border border-red/40 bg-red/10 px-[2.4vw] py-[2vh] font-mono text-[2vw] font-bold text-red">DIES</span>
          <span className="text-muted text-[2.4vw]">→</span>
          <span className="rounded-xl border border-muted/40 bg-card px-[2.4vw] py-[2vh] font-mono text-[2vw] font-bold text-muted">WE WATCH</span>
          <span className="text-muted text-[2.4vw]">→</span>
          <span className="rounded-xl border border-green/40 bg-green/10 px-[2.4vw] py-[2vh] font-mono text-[2vw] font-bold text-green">REVIVES</span>
          <span className="text-muted text-[2.4vw]">→</span>
          <span className="rounded-xl border border-primary bg-primary/15 px-[2.4vw] py-[2vh] font-mono text-[2vw] font-bold text-primary">WE STRIKE</span>
        </div>
      </div>
    </Slide>
  );
}
