import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/ai.png";

export default function Slide110() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            A plain-English <span className="text-primary">Summary</span> on every signal
          </>
        }
      >
        <ProductRender src={render} alt="Big Dipper Summary" className="max-w-[36vw]" />
      </SplitFeature>
    </Slide>
  );
}
