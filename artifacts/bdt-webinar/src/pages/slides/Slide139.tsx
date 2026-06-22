import { Slide } from "@/components/kit";

export default function Slide139() {
  return (
    <Slide showClaim>
      <div className="flex items-center gap-[1.5vw] mb-[2vh]"><span className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-primary">Q&amp;A · 139</span></div>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[4.6vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">'How many trades will I get?'</h1>
        <div className="mt-[3vh] text-[2.6vw] text-primary font-semibold max-w-[70vw] [text-wrap:pretty] space-y-[1vh]">
          <p>Quality over quantity — only the best setups.</p>
        </div>
      </div>
    </Slide>
  );
}
