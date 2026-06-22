import { Slide, SplitFeature, DeviceFrame } from "@/components/kit";
import shot from "@assets/image_1782156233587.png";

export default function Slide107() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            Fast-Action Alerts — <span className="text-primary">the moment a dip rips</span>
          </>
        }
      >
        <DeviceFrame
          kind="plain"
          src={shot}
          alt="Fast-Action Alert — all four conditions confirmed"
          className="max-w-[30vw]"
        />
      </SplitFeature>
    </Slide>
  );
}
