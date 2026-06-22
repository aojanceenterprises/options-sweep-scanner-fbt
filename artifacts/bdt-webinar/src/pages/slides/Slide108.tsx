import { Slide, SplitFeature, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/dipmeter.png";

export default function Slide108() {
  return (
    <Slide>
      <SplitFeature
        title={
          <>
            The <span className="text-primary">Dip meter</span> on every stock — see who's loaded
          </>
        }
      >
        <ProductRender src={render} alt="The Dip meter on every stock" className="max-w-[30vw]" />
      </SplitFeature>
    </Slide>
  );
}
