import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/blitz.png";

export default function Slide115() {
  return (
    <Slide>
      <SplitFeature
        kicker="BONUS"
        check={false}
        title={
          <>
            the <span className="text-primary">Blitz Options Starter</span>
          </>
        }
        sub={
          <>
            For the aggressive trader. Value:{" "}
            <span className="text-accent font-semibold">$497</span>
          </>
        }
      >
        <ProductRender src={render} alt="Blitz Options Starter" className="max-w-[25vw]" />
      </SplitFeature>
    </Slide>
  );
}
