import { Slide, LiveChatCue } from "@/components/kit";

export default function SlideChatExcited() {
  return (
    <Slide>
      <div className="max-w-[74vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5.6vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
          Before we dive in — who's fired up?
        </h1>
        <p className="mt-[3vh] text-[2.3vw] text-muted max-w-[50vw] [text-wrap:pretty]">
          Drop a <span className="text-accent font-semibold">🔥</span> in the chat right now if you're ready to learn how to trade the dip.
        </p>
        <div className="mt-[5vh]">
          <LiveChatCue />
        </div>
      </div>
    </Slide>
  );
}
