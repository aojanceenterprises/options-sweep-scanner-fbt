import { Slide, Kicker, ValueRow } from "@/components/kit";

export default function SlideCoreToolkit() {
  return (
    <Slide pad={false} className="justify-center px-[6vw]">
      <div className="max-w-[72vw] mx-auto flex flex-col w-full">
        <div className="text-center">
          <Kicker color="text-primary">YOUR CORE TOOLKIT</Kicker>
          <h1 className="mt-[2.5vh] font-display font-black text-[4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
            Everything, in one place
          </h1>
        </div>
        <div className="mt-[4vh] flex flex-col gap-[1.6vh]">
          <ValueRow label="The Big Dipper Dashboard — 70+ tickers, live" />
          <ValueRow label="Fast-Action Alerts — the moment a dip rips" />
          <ValueRow label="The Dip meter on every stock" />
          <ValueRow label="Tier rankings — only the highest-win-rate setups" />
          <ValueRow label="A plain-English summary on every signal" />
          <ValueRow label="Little Dipper VIP — the deepest, best setups" />
        </div>
      </div>
    </Slide>
  );
}
