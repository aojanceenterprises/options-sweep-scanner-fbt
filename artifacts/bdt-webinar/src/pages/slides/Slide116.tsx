import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/track.png";

export default function Slide116() {
  return (
    <Slide>
      <SplitFeature
        kicker="BONUS"
        check={false}
        title={
          <>
            the <span className="text-primary">live track record</span>
          </>
        }
        sub={
          <>
            Every trade, time-stamped, nothing hidden. Value:{" "}
            <span className="text-accent font-semibold">$497</span>
          </>
        }
      >
        <ProductRender src={render} alt="Live track record" className="max-w-[40vw]" />
      </SplitFeature>
    </Slide>
  );
}
