import { Slide } from "@/components/kit";
import dashImg from "@assets/bdt_dashboard_1782154815409.png";

export default function Slide064() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.2fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Now meet the system: the Big Dipper Dashboard</h1>
          
        </div>
        <div className="aspect-video w-full rounded-2xl overflow-hidden bg-card" style={{ border: "1px solid rgba(34,211,238,0.35)", boxShadow: "0 0 50px rgba(34,211,238,0.15)" }}>
          <img src={dashImg} alt="Big Dipper Dashboard" className="w-full h-full object-cover" />
        </div>
      </div>
    </Slide>
  );
}
