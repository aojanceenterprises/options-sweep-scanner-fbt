import { Slide } from "@/components/kit";

export default function Slide123() {
  return (
    <Slide showDipper={false} className="items-center justify-center text-center">
      <div className="font-mono text-[1.3vw] font-bold tracking-[0.4em] uppercase text-primary mb-[2vh]">THE OFFER · 123</div>
      <h1 className="font-display font-black text-[16vw] leading-[0.85] tracking-tighter text-primary" style={{ textShadow: "0 0 80px rgba(34,211,238,0.45)" }}>FREE</h1>
      <div className="mt-[3vh] text-[2.8vw] font-bold text-text">100% free. No credit card.</div>
    </Slide>
  );
}
