import { Slide, SplitFeature } from "@/components/kit";
import dashImg from "@assets/bdt_dashboard_1782154815409.png";

export default function Slide106() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            The Big Dipper Dashboard — <span className="text-primary">70+ tickers</span>, live, every sector
          </>
        }
      >
        <div className="rounded-[0.8vw] overflow-hidden" style={{ boxShadow: "0 0 60px rgba(34,211,238,0.18)" }}>
          <img src={dashImg} alt="Big Dipper Dashboard" className="block w-full h-auto" />
        </div>
      </SplitFeature>
    </Slide>
  );
}
