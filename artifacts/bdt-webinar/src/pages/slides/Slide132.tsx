import { Slide } from "@/components/kit";

export default function Slide132() {
  return (
    <Slide showClaim>
      <div className="flex-1 flex flex-col justify-center max-w-[76vw]">
        <h1 className="font-display font-black text-[5.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">Step 1 — Click the link</h1>
        <div className="mt-[5vh] inline-flex w-fit items-center gap-[1.2vw] rounded-full bg-primary px-[4vw] py-[2.4vh] font-display font-black text-[2.6vw] text-bg" style={{ boxShadow: "0 0 60px rgba(34,211,238,0.5)" }}>
          CLAIM FREE ACCESS <span>→</span>
        </div>
        <div className="mt-[3vh] font-mono text-[1.9vw] tracking-[0.12em] text-primary">www.findbettertrades.com/big</div>
      </div>
    </Slide>
  );
}
