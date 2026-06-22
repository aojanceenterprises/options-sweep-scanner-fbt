import { Slide } from "@/components/kit";
import dashImg from "@assets/bdt_dashboard_1782154815409.png";

export default function Slide094() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.2fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">This is what it feels like to never miss the bounce again</h1>
        </div>
        <div className="w-full rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(34,211,238,0.35)", boxShadow: "0 0 60px rgba(34,211,238,0.18)" }}>
          <img src={dashImg} alt="Big Dipper Dashboard — live trades in progress" className="w-full block" />
        </div>
      </div>
    </Slide>
  );
}
