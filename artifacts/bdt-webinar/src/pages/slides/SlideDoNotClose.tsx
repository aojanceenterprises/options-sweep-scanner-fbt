import { Slide } from "@/components/kit";

export default function SlideDoNotClose() {
  return (
    <Slide showDipper={false} pad={false} className="items-center justify-center text-center px-[5vw]">
      <div className="font-mono text-[1.7vw] font-black tracking-[0.45em] uppercase text-[#f59e0b]">
        One rule — don't skip this
      </div>
      <h1
        className="mt-[3vh] font-display font-black text-[9.4vw] leading-[0.88] tracking-tighter text-primary"
        style={{ textShadow: "0 0 100px rgba(34,211,238,0.6)" }}
      >
        <span className="block">DO NOT CLOSE</span>
        <span className="block">THE PAGE</span>
      </h1>
      <div className="mt-[3vh] h-[0.6vh] w-[20vw] rounded-full bg-[#f59e0b]" style={{ boxShadow: "0 0 32px rgba(245,158,11,0.75)" }} />
      <p className="mt-[4vh] text-[2.2vw] text-muted max-w-[56vw] mx-auto [text-wrap:pretty]">
        In a second I'll drop the link. When you open it, you land on a page — stay on it. Don't close it. I'm not finished with you yet.
      </p>
    </Slide>
  );
}
