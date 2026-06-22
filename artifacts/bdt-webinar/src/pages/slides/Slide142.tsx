import { BigDipper, Slide } from "@/components/kit";

export default function Slide142() {
  return (
    <Slide pad={false} showDipper={false}>
      <div className="flex-1 flex flex-col items-center justify-center text-center px-[8vw]">
        <BigDipper className="w-[40vw] mb-[4vh] opacity-90" />
        <div className="font-mono text-[1.5vw] font-bold tracking-[0.4em] uppercase text-primary mb-[3vh]">Trade the Dip. Ride the Rip.</div>
        <h1 className="font-display font-black text-[6vw] leading-[1.0] tracking-tight text-text [text-wrap:balance]">Claim your free access now</h1>
        <div className="mt-[5vh] inline-flex items-center gap-[1.2vw] rounded-full bg-primary px-[4vw] py-[2.4vh] font-display font-black text-[2.6vw] text-bg" style={{ boxShadow: "0 0 60px rgba(34,211,238,0.5)" }}>
          CLAIM FREE ACCESS <span>→</span>
        </div>
        <div className="mt-[3vh] font-mono text-[2vw] tracking-[0.12em] text-primary">www.findbettertrades.com/big</div>
      </div>
    </Slide>
  );
}
