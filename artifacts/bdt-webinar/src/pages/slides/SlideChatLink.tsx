import { Slide, LiveChatCue } from "@/components/kit";
import { OFFER } from "@/data/offer";

export default function SlideChatLink() {
  return (
    <Slide>
      <div className="max-w-[74vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5.4vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
          Michael — go ahead and drop the link now.
        </h1>
        <p className="mt-[3vh] text-[2.3vw] text-muted max-w-[50vw] [text-wrap:pretty]">
          Free access while we're live. Tap it and you're in.
        </p>
        <div className="mt-[4vh] font-mono text-[2.4vw] tracking-[0.12em] text-primary">
          {OFFER.url}
        </div>
        <div className="mt-[4vh]">
          <LiveChatCue label="LINK IN CHAT" />
        </div>
      </div>
    </Slide>
  );
}
