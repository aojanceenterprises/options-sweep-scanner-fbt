import { Slide, Kicker, LiveChatCue } from "@/components/kit";

export default function SlideTypeIn() {
  return (
    <Slide showClaim>
      <div className="max-w-[78vw] mx-auto flex flex-col items-center text-center">
        <Kicker color="text-primary">CHECK IN</Kicker>
        <h1 className="mt-[3vh] font-display font-black text-[5vw] leading-[1.03] tracking-tight text-text [text-wrap:balance]">
          Got it open? Type "IN" in the chat.
        </h1>
        <p className="mt-[3.5vh] text-[2.2vw] text-muted max-w-[50vw] [text-wrap:pretty]">
          I want to see who's with me before we keep going.
        </p>
        <div className="mt-[4vh]">
          <LiveChatCue label="LIVE CHAT" />
        </div>
      </div>
    </Slide>
  );
}
