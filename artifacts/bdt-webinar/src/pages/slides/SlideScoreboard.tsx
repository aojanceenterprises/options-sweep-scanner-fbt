import { Slide } from "@/components/kit";
import wonImg from "@assets/image_1782316467679.png";

export default function SlideScoreboard() {
  return (
    <Slide>
      <div className="flex-1 grid grid-cols-[1fr_1.05fr] gap-[4vw] items-center">
        <div>
          <div className="font-mono text-[1.4vw] font-bold tracking-[0.3em] text-accent mb-[2vh]">
            THE WIN COLUMN
          </div>
          <h1 className="font-display font-black text-[4.2vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">
            Real tickers. Real exits. Logged automatically.
          </h1>
          <div className="mt-[3vh] text-[1.9vw] text-muted [text-wrap:pretty] max-w-[34vw]">
            Every closed trade lands here — entry, exit, target, and the option play
            right beside it. Nothing cherry-picked.
          </div>
        </div>
        <div
          className="w-full rounded-2xl overflow-hidden"
          style={{
            border: "1px solid rgba(34,211,238,0.35)",
            boxShadow: "0 0 60px rgba(34,211,238,0.18)",
            maxHeight: "82vh",
          }}
        >
          <img
            src={wonImg}
            alt="Won trades — CAT and ZM"
            className="w-full block"
            style={{ objectFit: "cover", objectPosition: "top" }}
          />
        </div>
      </div>
    </Slide>
  );
}
