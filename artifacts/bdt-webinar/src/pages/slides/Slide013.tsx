import { Slide, Kicker, StatBig } from "@/components/kit";

export default function Slide013() {
  return (
    <Slide>
      <Kicker>THE LEAD · 013</Kicker>
      <div className="mt-auto">
        <h2 className="font-display font-bold text-[3.2vw] tracking-tight text-text mb-[1vh]">112 wins. Real trades.</h2>
        <StatBig value="112" label="WINS ON THE LIVE SCOREBOARD" color="#22c55e" />
        <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[60vw] space-y-[1vh]">
          <p>Not '20/20 hindsight.' Receipts.</p>
        </div>
      </div>
    </Slide>
  );
}
