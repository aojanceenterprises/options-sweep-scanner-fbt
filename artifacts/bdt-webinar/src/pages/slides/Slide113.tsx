import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/radar.png";

export default function Slide113() {
  return (
    <Slide>
      <SplitFeature
        kicker="BONUS"
        check={false}
        title={
          <>
            the <span className="text-primary">Sector Radar</span>
          </>
        }
        sub={
          <>
            Catch entire industries reviving. Value:{" "}
            <span className="text-accent font-semibold">$497</span>
          </>
        }
      >
        <ProductRender
          src={render}
          alt="Sector Radar — Snapback readiness by sector"
          className="max-w-[30vw]"
        />
      </SplitFeature>
    </Slide>
  );
}
