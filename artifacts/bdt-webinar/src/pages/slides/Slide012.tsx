import { Slide, StatBig } from "@/components/kit";

export default function Slide012() {
  return (
    <Slide>
      <div className="w-full flex flex-col items-center text-center">
        <h2 className="font-display font-bold text-[3.2vw] tracking-tight text-text mb-[1vh]">And I can prove it</h2>
        <StatBig value="76.7" unit="%" label="LIVE WIN RATE" color="#22d3ee" />
        <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[60vw] space-y-[1vh]">
          <p>A live, time-stamped scoreboard.</p>
        </div>
      </div>
    </Slide>
  );
}
