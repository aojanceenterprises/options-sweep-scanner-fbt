import { Slide, SplitFeature, DeviceFrame } from "@/components/kit";
import shot from "@assets/image_1782156244484.png";

export default function Slide109() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            Tier rankings — <span className="text-primary">only the highest-win-rate setups</span>
          </>
        }
      >
        <DeviceFrame kind="laptop" src={shot} alt="Performance stats — win rate by ticker" />
      </SplitFeature>
    </Slide>
  );
}
