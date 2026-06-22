import { BigDipper, Slide } from "@/components/kit";

export default function Slide001() {
  return (
    <Slide pad={false} showDipper={false} showCamera={false}>
      <div className="flex-1 flex flex-col items-center justify-center text-center px-[8vw]">
        <BigDipper animated className="w-[44vw] mb-[3vh] opacity-95" />
        <div className="anim-fade d1 mb-[4.5vh]">
          <div className="anim-glow inline-flex items-center gap-[1vw] rounded-full border border-primary/40 bg-primary/10 px-[2.2vw] py-[1.1vh]">
            <span className="inline-block w-[0.85vw] h-[0.85vw] rounded-full bg-primary" />
            <span className="font-mono text-[1.25vw] font-bold tracking-[0.35em] uppercase text-primary">
              Live Training · 100% Free
            </span>
          </div>
        </div>
        <h1 className="font-display font-black text-[7.6vw] leading-[0.98] tracking-tight [text-wrap:balance] anim-rise d2">
          <span className="text-text">Trade the Dip.</span>
          <br />
          <span className="text-primary">Ride the Rip.</span>
        </h1>
        <p className="mt-[4vh] text-[2.1vw] leading-snug text-muted max-w-[58vw] anim-rise d3">
          The 30-minute system that buys the fear — and sells the snapback.
        </p>
      </div>
    </Slide>
  );
}
