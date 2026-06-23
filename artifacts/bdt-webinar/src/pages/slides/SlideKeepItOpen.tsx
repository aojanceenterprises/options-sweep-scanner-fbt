import { Slide } from "@/components/kit";

export default function SlideKeepItOpen() {
  return (
    <Slide showClaim showDipper={false} pad={false} className="items-center justify-center text-center px-[5vw]">
      <div className="font-mono text-[1.7vw] font-black tracking-[0.45em] uppercase text-[#f59e0b]">
        Still with me
      </div>
      <h1
        className="mt-[3vh] font-display font-black text-[9vw] leading-[0.9] tracking-tighter text-primary"
        style={{ textShadow: "0 0 90px rgba(34,211,238,0.55)" }}
      >
        <span className="block">KEEP THAT</span>
        <span className="block">PAGE OPEN</span>
      </h1>
      <div className="mt-[3vh] h-[0.5vh] w-[18vw] rounded-full bg-[#f59e0b]" style={{ boxShadow: "0 0 30px rgba(245,158,11,0.7)" }} />
      <p className="mt-[4vh] text-[2.2vw] text-muted max-w-[56vw] mx-auto [text-wrap:pretty]">
        You've claimed your free access — perfect. Now don't close that page yet. The next two minutes are worth it.
      </p>
    </Slide>
  );
}
