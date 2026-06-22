import { Slide, DeviceStackHero } from "@/components/kit";

export default function Slide120() {
  return (
    <Slide showDipper={false} className="justify-center">
      <div className="w-full flex flex-col items-center text-center">
        <div className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-accent mb-[1.5vh]">
          EVERYTHING YOU GET
        </div>
        <h1 className="font-display font-black text-[3.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">
          The dashboard, alerts, Summary, VIP signals, the bonuses... far more
        </h1>
        <DeviceStackHero className="mt-[3vh]" />
      </div>
    </Slide>
  );
}
