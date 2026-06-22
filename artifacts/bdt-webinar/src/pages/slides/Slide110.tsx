import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/ai.png";

export default function Slide110() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            <span className="text-primary">AI trade insights</span> on every signal
          </>
        }
      >
        <ProductRender src={render} alt="AI Trade Insights" className="max-w-[36vw]" />
      </SplitFeature>
    </Slide>
  );
}
