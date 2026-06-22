import { Slide, LiveChatCue } from "@/components/kit";

export default function SlideChatWinner() {
  return (
    <Slide>
      <div className="max-w-[74vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[5vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">
          Hey Michael — pull up a recent one. Check this out.
        </h1>
        <p className="mt-[3vh] text-[2.3vw] text-muted max-w-[50vw] [text-wrap:pretty]">
          This is exactly the kind of setup the dashboard flags. Watch the chat light up.
        </p>
        <div className="mt-[5vh]">
          <LiveChatCue label="WATCH THE CHAT" />
        </div>
      </div>
    </Slide>
  );
}
