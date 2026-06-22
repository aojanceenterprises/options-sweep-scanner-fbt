import { Slide, SplitFeature, DeviceFrame } from "@/components/kit";
import shot from "@assets/image_1782156236233.png";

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
        <DeviceFrame
          kind="browser"
          src={shot}
          alt="Sector Radar — Snapback readiness by sector"
          className="max-w-[34vw]"
        />
      </SplitFeature>
    </Slide>
  );
}
