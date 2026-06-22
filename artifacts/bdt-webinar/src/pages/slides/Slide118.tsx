import { Slide, Kicker, Fill, ValueRow } from "@/components/kit";

export default function Slide118() {
  return (
    <Slide>
      <Kicker color="text-accent">THE OFFER · 118</Kicker>
      <div className="mt-[1vh]"><h1 className="font-display font-black text-[3.4vw] tracking-tight text-text">Let's add it all up</h1></div>
      <div className="mt-auto space-y-[1.4vh]">
        <ValueRow label="Full Big Dipper Dashboard — 70+ tickers" value="$[ X ]" />
        <ValueRow label="Fast-Action Alerts + the Dip meter + Tiers" value="$[ X ]" />
        <ValueRow label="AI trade insights + Little Dipper VIP signals" value="$[ X ]" hex="#8b5cf6" />
        <ValueRow label="Sector Radar + 3-Trade Playbook + Blitz Starter" value="$[ X ]" hex="#f59e0b" />
        <ValueRow label="The live, time-stamped track record" value="$[ X ]" hex="#22c55e" />
        <div className="flex items-center justify-between gap-[2vw] rounded-xl border border-accent/50 bg-accent/10 px-[2.4vw] py-[2vh]">
          <span className="font-display font-black text-[2.4vw] text-text">Total value</span>
          <Fill>$[ total ]</Fill>
        </div>
      </div>
    </Slide>
  );
}
