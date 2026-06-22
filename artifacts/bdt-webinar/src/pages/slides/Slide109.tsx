import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/track.png";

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
        <ProductRender src={render} alt="Tier rankings — highest win-rate setups" className="max-w-[40vw]" />
      </SplitFeature>
    </Slide>
  );
}
