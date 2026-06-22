import { Slide } from "@/components/kit";

export default function SlideOneDecision() {
  return (
    <Slide showClaim>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">It comes down to one small decision — right now.</h1>
        <p className="mt-[3.5vh] text-[2.3vw] text-muted max-w-[54vw] [text-wrap:pretty]">Claim it, or watch the next one go without you.</p>
      </div>
    </Slide>
  );
}
