import { Slide, SplitFeature, DeviceFrame } from "@/components/kit";
import shot from "@assets/image_1782156241333.png";

export default function Slide111() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            <span className="text-primary">Little Dipper VIP</span> signals — the deepest, best setups
          </>
        }
      >
        <DeviceFrame kind="browser" src={shot} alt="The Lab — VIP ticker requests and backtesting" />
      </SplitFeature>
    </Slide>
  );
}
