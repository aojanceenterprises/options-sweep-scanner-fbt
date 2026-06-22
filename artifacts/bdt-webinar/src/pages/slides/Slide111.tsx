import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/vip.png";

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
        <ProductRender src={render} alt="Little Dipper VIP signals" className="max-w-[25vw]" />
      </SplitFeature>
    </Slide>
  );
}
