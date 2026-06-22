import { Slide, ProductRender } from "@/components/kit";
import render from "@assets/bdt_renders/community.png";

export default function Slide128() {
  return (
    <Slide>
      <div className="max-w-[84vw] mx-auto grid grid-cols-[1.25fr_0.75fr] gap-[4vw] items-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
          But I can only open this to a <span className="text-primary">limited group</span>
        </h1>
        <ProductRender src={render} alt="Live community" className="max-w-[22vw]" />
      </div>
    </Slide>
  );
}
