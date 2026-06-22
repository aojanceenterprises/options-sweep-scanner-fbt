import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/dashboard.png";

export default function Slide106() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            The Big Dipper Dashboard — <span className="text-primary">70+ tickers</span>, live, every sector
          </>
        }
      >
        <ProductRender src={render} alt="Big Dipper Dashboard" className="max-w-[40vw]" />
      </SplitFeature>
    </Slide>
  );
}
