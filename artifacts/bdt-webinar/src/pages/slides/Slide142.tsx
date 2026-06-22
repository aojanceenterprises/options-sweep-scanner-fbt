import { Slide, DeviceStackHero } from "@/components/kit";

export default function Slide142() {
  return (
    <Slide pad={false} showDipper={false} className="justify-center px-[6vw] py-[2vh]">
      <div className="w-full flex flex-col items-center text-center">
        <div className="font-mono text-[1.15vw] font-bold tracking-[0.4em] uppercase text-primary mb-[0.8vh]">
          Trade the Dip. Ride the Rip.
        </div>
        <h1
          className="font-display font-black text-[3.6vw] leading-[0.95] tracking-tight text-text [text-wrap:balance]"
          style={{ textShadow: "0 0 60px rgba(34,211,238,0.35)" }}
        >
          Claim your <span className="text-primary">free access</span> now
        </h1>

        <DeviceStackHero freeAccess className="mt-[0.8vh] max-w-[43vw]" />

        <div
          className="mt-[1.2vh] inline-flex items-center gap-[1vw] rounded-full bg-primary px-[3vw] py-[1.4vh] font-display font-black text-[2vw] text-bg"
          style={{ boxShadow: "0 0 60px rgba(34,211,238,0.5)" }}
        >
          CLAIM FREE ACCESS <span>→</span>
        </div>
        <div className="mt-[1vh] font-mono text-[1.6vw] tracking-[0.12em] text-primary">
          www.findbettertrades.com/big
        </div>
      </div>
    </Slide>
  );
}
