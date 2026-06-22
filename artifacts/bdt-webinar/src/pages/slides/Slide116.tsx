import { Slide, SplitFeature, DeviceFrame } from "@/components/kit";
import shot from "@assets/image_1782156244484.png";

export default function Slide116() {
  return (
    <Slide>
      <SplitFeature
        kicker="BONUS"
        check={false}
        title={
          <>
            the <span className="text-primary">live track record</span>
          </>
        }
        sub={
          <>
            Every trade, time-stamped, nothing hidden. Value:{" "}
            <span className="text-accent font-semibold">$497</span>
          </>
        }
      >
        <DeviceFrame kind="laptop" src={shot} alt="Performance stats — full backtest track record" />
      </SplitFeature>
    </Slide>
  );
}
