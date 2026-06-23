import { Slide } from "@/components/kit";
import everythingHero from "@assets/image_1782179042314.png";

export default function Slide120() {
  return (
    <Slide showDipper={false} pad={false} className="items-center justify-center px-[3vw] py-[3vh]">
      <img
        src={everythingHero}
        alt="Everything you get — the Big Dipper dashboard, Fast-Action alerts, Summary, the Dip meter, VIP signals, Sector Radar, the Playbook, and Blitz Options bonuses"
        className="max-w-[90vw] max-h-[88vh] w-auto h-auto object-contain"
        style={{ filter: "drop-shadow(0 30px 80px rgba(0,0,0,0.55))" }}
      />
    </Slide>
  );
}
