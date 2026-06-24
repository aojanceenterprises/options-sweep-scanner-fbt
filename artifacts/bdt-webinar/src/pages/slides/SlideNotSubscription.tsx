import { Slide } from "@/components/kit";

export default function SlideNotSubscription() {
  return (
    <Slide showClaim showDipper={false} pad={false} className="items-center justify-center text-center px-[5vw]">
      <div className="font-mono text-[1.7vw] font-black tracking-[0.45em] uppercase text-primary">
        Read this twice
      </div>
      <h1
        className="mt-[3vh] font-display font-black text-[7vw] leading-[0.92] tracking-tighter text-text"
        style={{ textShadow: "0 0 90px rgba(34,211,238,0.4)" }}
      >
        <span className="block">This is not a</span>
        <span className="block text-primary">subscription.</span>
      </h1>
      <div className="mt-[4.5vh] flex flex-wrap items-center justify-center gap-[1.2vw] max-w-[66vw]">
        <span className="rounded-full border border-white/12 bg-card/70 px-[2vw] py-[1.2vh] text-[1.7vw] text-text">
          No monthly billing
        </span>
        <span className="rounded-full border border-white/12 bg-card/70 px-[2vw] py-[1.2vh] text-[1.7vw] text-text">
          No auto-renew
        </span>
        <span className="rounded-full border border-white/12 bg-card/70 px-[2vw] py-[1.2vh] text-[1.7vw] text-text">
          No surprise charge
        </span>
      </div>
      <p className="mt-[4.5vh] text-[2.1vw] text-muted max-w-[56vw] mx-auto [text-wrap:pretty]">
        You pay once, and you're covered for two full years. When that's up — and only then — it's your call.
      </p>
    </Slide>
  );
}
