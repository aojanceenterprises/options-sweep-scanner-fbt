import { Slide } from "@/components/kit";

export default function SlideDay31() {
  return (
    <Slide showClaim showDipper={false} pad={false} className="items-center justify-center text-center px-[5vw]">
      <div className="font-mono text-[1.7vw] font-black tracking-[0.45em] uppercase text-[#f59e0b]">
        After your 30 days
      </div>
      <h1
        className="mt-[3vh] font-display font-black text-[8vw] leading-[0.9] tracking-tighter text-text"
        style={{ textShadow: "0 0 90px rgba(245,158,11,0.4)" }}
      >
        <span className="block">On day 31,</span>
        <span className="block text-[#f59e0b]">it locks.</span>
      </h1>
      <div
        className="mt-[3vh] h-[0.5vh] w-[18vw] rounded-full bg-[#f59e0b]"
        style={{ boxShadow: "0 0 30px rgba(245,158,11,0.7)" }}
      />
      <p className="mt-[4vh] text-[2.2vw] text-muted max-w-[58vw] mx-auto [text-wrap:pretty]">
        Your trial is the full dashboard — every signal, every alert, free for 30 days. After that it goes dark unless you keep it. So the only real question is how you keep it.
      </p>
    </Slide>
  );
}
