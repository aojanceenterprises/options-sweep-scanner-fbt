import { Slide } from "@/components/kit";

export default function Slide136() {
  return (
    <Slide showClaim>
      <div className="flex items-center gap-[1.5vw] mb-[2vh]"><span className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-primary">Q&amp;A · 136</span></div>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[4.6vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">'Do I need options experience?'</h1>
        <div className="mt-[3vh] text-[2.6vw] text-primary font-semibold max-w-[70vw] [text-wrap:pretty] space-y-[1vh]">
          <p>No — start with shares. Add the Blitz when you're ready.</p>
        </div>
      </div>
    </Slide>
  );
}
