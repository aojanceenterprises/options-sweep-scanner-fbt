import { Slide } from "@/components/kit";

export default function SlideDoNotClose() {
  return (
    <Slide showDipper={false} pad={false} className="items-center justify-center text-center px-[5vw]">
      <div className="font-mono text-[1.6vw] font-bold tracking-[0.4em] uppercase text-accent">One rule</div>
      <h1
        className="mt-[2.5vh] font-display font-black text-[8.6vw] leading-[0.92] tracking-tighter text-primary"
        style={{ textShadow: "0 0 80px rgba(34,211,238,0.45)" }}
      >
        <span className="block">DO NOT CLOSE</span>
        <span className="block">THE PAGE</span>
      </h1>
      <p className="mt-[5vh] text-[2.2vw] text-muted max-w-[56vw] mx-auto [text-wrap:pretty]">
        In a second I'll drop the link. When you open it, you land on a page — stay on it. Don't close it. I'm not finished with you yet.
      </p>
    </Slide>
  );
}
