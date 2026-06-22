import { BigDipper, Slide } from "@/components/kit";

export default function Slide001() {
  return (
    <Slide pad={false} showDipper={false}>
      <div className="flex-1 flex flex-col items-center justify-center text-center px-[8vw]">
        <BigDipper className="w-[46vw] mb-[5vh] opacity-90" />
        <div className="font-mono text-[1.5vw] font-bold tracking-[0.4em] uppercase text-primary mb-[3vh]">The Big Dipper Dashboard</div>
        <h1 className="font-display font-black text-[7vw] leading-[1.0] tracking-tight [text-wrap:balance]">
          <span className="text-text">Trade the Dip.</span>{" "}
          <span className="text-primary">Ride the Rip.</span>
        </h1>
      </div>
    </Slide>
  );
}
