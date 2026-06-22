import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/playbook.png";

export default function Slide114() {
  return (
    <Slide>
      <SplitFeature
        kicker="BONUS"
        check={false}
        title={
          <>
            the <span className="text-primary">3-Trade Playbook</span>
          </>
        }
        sub={
          <>
            Exactly how to take each path. Value:{" "}
            <span className="text-accent font-semibold">$497</span>
          </>
        }
      >
        <ProductRender src={render} alt="The 3-Trade Playbook" className="max-w-[34vw]" />
      </SplitFeature>
    </Slide>
  );
}
