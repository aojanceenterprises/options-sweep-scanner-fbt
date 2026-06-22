import { Slide, ValueRow } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function Slide118() {
  return (
    <Slide>
      <div className="text-center"><h1 className="font-display font-black text-[3.4vw] tracking-tight text-text">Let's add it all up</h1></div>
      <div className="mt-[4vh] space-y-[1.4vh]">
        <ValueRow label="Full Big Dipper Dashboard — 70+ tickers" value={OFFER.stack.dashboard} />
        <ValueRow label="Fast-Action Alerts + the Dip meter + Tiers" value={OFFER.stack.alerts} />
        <ValueRow label="Big Dipper Summary + Little Dipper VIP signals" value={OFFER.stack.summaryVip} hex="#8b5cf6" />
        <ValueRow label="Sector Radar + 3-Trade Playbook + Blitz Starter" value={OFFER.stack.bonuses} hex="#f59e0b" />
        <ValueRow label="The live, time-stamped track record" value={OFFER.stack.trackRecord} hex="#22c55e" />
        <div className="flex items-center justify-between gap-[2vw] rounded-xl border border-accent/50 bg-accent/10 px-[2.4vw] py-[2vh]">
          <span className="font-display font-black text-[2.4vw] text-text">Total value</span>
          <span className="font-mono font-black text-[2.8vw] text-accent">{OFFER.valueTotal}</span>
        </div>
      </div>
    </Slide>
  );
}
