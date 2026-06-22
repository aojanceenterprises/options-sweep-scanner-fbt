import { Slide, SplitFeature, DeviceFrame } from "@/components/kit";
import shot from "@assets/image_1782156238822.png";

export default function Slide115() {
  return (
    <Slide>
      <SplitFeature
        kicker="BONUS"
        check={false}
        title={
          <>
            the <span className="text-primary">Blitz Options Starter</span>
          </>
        }
        sub={
          <>
            For the aggressive trader. Value:{" "}
            <span className="text-accent font-semibold">$497</span>
          </>
        }
      >
        <DeviceFrame kind="browser" src={shot} alt="Live trade with call option play" />
      </SplitFeature>
    </Slide>
  );
}
