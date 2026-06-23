import { Slide, Kicker, LiveChatCue } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideChatLink() {
  return (
    <Slide showClaim>
      <div className="max-w-[82vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-accent">MICHAEL — DROP THE LINK NOW</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5.4vw] leading-[1.02] tracking-tight text-text [text-wrap:balance]">
          There's your link. <span className="text-primary">Go claim it.</span>
        </h1>
        <div
          className="mt-[5vh] inline-flex items-center gap-[1.2vw] rounded-2xl border border-primary/50 bg-primary/[0.08] px-[3.4vw] py-[2.4vh] font-mono font-black text-[2.6vw] tracking-[0.04em] text-primary"
          style={{ boxShadow: "0 0 60px rgba(34,211,238,0.3)" }}
        >
          {OFFER.url}
        </div>
        <div className="mt-[4vh]">
          <LiveChatCue />
        </div>
      </div>
    </Slide>
  );
}
