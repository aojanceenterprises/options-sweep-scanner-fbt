import { Slide } from "@/components/kit";
import xluImg from "@assets/image_1782310571153.png";

export default function SlideXLUTrade() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.05fr] gap-[4vw] items-center">
        <div>
          <div className="inline-flex items-center px-[1.4vw] py-[0.6vh] rounded-full mb-[2.5vh]" style={{ background: "rgba(34,211,238,0.1)", border: "1px solid rgba(34,211,238,0.35)" }}>
            <span className="font-mono text-[1vw] tracking-[0.3em] text-primary uppercase">Real Live Trade · In Progress</span>
          </div>
          <h1 className="font-display font-black text-[4.2vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">XLU. June 18, 9:30 AM. A Little Dipper just fired.</h1>
          <div className="mt-[3vh] space-y-[1.8vh] text-[2vw] text-muted [text-wrap:pretty] max-w-[34vw]">
            <p>All 4 BD Engine conditions locked in. The system flagged the entry the moment the candle closed.</p>
            <p>Here's exactly what happened — and the <span className="text-text font-semibold">three ways you could have traded it.</span></p>
          </div>
          <div className="mt-[4vh] flex gap-[3vw]">
            <div>
              <div className="font-mono text-[0.95vw] tracking-[0.2em] text-muted uppercase">Signal</div>
              <div className="font-display font-black text-[2.8vw] text-primary leading-none mt-[0.5vh]">Little Dipper</div>
              <div className="font-mono text-[0.9vw] text-muted tracking-[0.1em] mt-[0.5vh]">VIP · Tier 5 Apex</div>
            </div>
            <div>
              <div className="font-mono text-[0.95vw] tracking-[0.2em] text-muted uppercase">Win Rate</div>
              <div className="font-display font-black text-[2.8vw] text-accent leading-none mt-[0.5vh]">85.7%</div>
              <div className="font-mono text-[0.9vw] text-muted tracking-[0.1em] mt-[0.5vh]">on XLU signals</div>
            </div>
          </div>
        </div>
        <div className="w-full rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(34,211,238,0.3)", boxShadow: "0 0 50px rgba(34,211,238,0.15)", maxHeight: "80vh" }}>
          <img
            src={xluImg}
            alt="XLU live trade — Big Dipper Dashboard"
            className="w-full block"
            style={{ objectFit: "cover", objectPosition: "top" }}
          />
        </div>
      </div>
    </Slide>
  );
}
