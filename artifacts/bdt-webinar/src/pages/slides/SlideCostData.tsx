import { Slide } from "@/components/kit";

export default function SlideCostData() {
  return (
    <Slide>
      <div className="max-w-[80vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Live market data isn't free
        </h1>
        <p className="mt-[3.5vh] text-[2.4vw] text-muted max-w-[54vw] [text-wrap:pretty]">
          Every quote, every 30-minute bar, every ticker — streamed from a professional market feed that costs real money, every single month.
        </p>
      </div>
    </Slide>
  );
}
