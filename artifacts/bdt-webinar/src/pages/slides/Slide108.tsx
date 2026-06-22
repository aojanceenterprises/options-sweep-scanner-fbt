import { Slide, SplitFeature, DeviceFrame } from "@/components/kit";
import shot from "@assets/image_1782156247503.png";

export default function Slide108() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            The <span className="text-primary">Dip meter</span> on every stock — see who's loaded
          </>
        }
      >
        <DeviceFrame kind="tablet" src={shot} alt="Ticker detail with The Dip depth-over-time" />
      </SplitFeature>
    </Slide>
  );
}
