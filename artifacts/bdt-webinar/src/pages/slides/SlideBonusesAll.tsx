import { Slide, Kicker, ValueRow } from "@/components/kit";

export default function SlideBonusesAll() {
  return (
    <Slide pad={false} className="justify-center px-[6vw]">
      <div className="max-w-[72vw] mx-auto flex flex-col w-full">
        <div className="text-center">
          <Kicker color="text-accent">AND THE BONUSES</Kicker>
          <h1 className="mt-[2.5vh] font-display font-black text-[4.2vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
            Yours too — at no extra cost
          </h1>
        </div>
        <div className="mt-[4.5vh] flex flex-col gap-[1.8vh]">
          <ValueRow label="The Sector Radar" hex="#f59e0b" />
          <ValueRow label="The 3-Trade Playbook" hex="#f59e0b" />
          <ValueRow label="The Blitz Options Starter" hex="#f59e0b" />
          <ValueRow label="The live track record" hex="#f59e0b" />
        </div>
      </div>
    </Slide>
  );
}
