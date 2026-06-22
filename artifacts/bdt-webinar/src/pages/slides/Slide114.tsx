import { Slide, SplitFeature } from "@/components/kit";
import shot from "@assets/generated_images/bonus_playbook_v2.png";

export default function Slide114() {
  return (
    <Slide>
      <SplitFeature
        kicker="BONUS"
        check={false}
        title={
          <>
            the <span className="text-primary">3-Trade Playbook</span>
          </>
        }
        sub={
          <>
            Exactly how to take each path. Value:{" "}
            <span className="text-accent font-semibold">$497</span>
          </>
        }
      >
        <div className="rounded-[0.8vw] overflow-hidden" style={{ boxShadow: "0 0 60px rgba(34,211,238,0.18)" }}>
          <img src={shot} alt="The 3-Trade Playbook" className="block w-full h-auto" />
        </div>
      </SplitFeature>
    </Slide>
  );
}
