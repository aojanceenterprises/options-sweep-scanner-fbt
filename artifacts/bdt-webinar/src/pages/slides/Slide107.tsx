import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/alerts.png";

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
        <ProductRender
          src={render}
          alt="Fast-Action Alert — all four conditions confirmed"
          className="max-w-[26vw]"
        />
      </SplitFeature>
    </Slide>
  );
}
