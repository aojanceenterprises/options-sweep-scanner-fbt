import { Slide, ChatWall } from "@/components/kit";

export default function SlideChatExcited() {
  return (
    <Slide>
      <div className="grid grid-cols-[1.1fr_1fr] gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5.2vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">Before we dive in — who's fired up?</h1>
          <p className="mt-[3vh] text-[2.2vw] text-muted max-w-[34vw] [text-wrap:pretty]">Drop a <span className="text-accent font-semibold">🔥</span> in the chat right now if you're ready to learn how to trade the dip.</p>
        </div>
        <ChatWall
          messages={[
            { name: "Mike R.", text: "🔥🔥🔥 let's go" },
            { name: "Sandra", text: "Ready!! been waiting all week" },
            { name: "Dave T.", text: "first time here, excited 🙌" },
            { name: "Jenn", text: "🔥" },
            { name: "Carlos", text: "pumped for this Ben" },
            { name: "Priya", text: "🔥 ready to learn" },
          ]}
        />
      </div>
    </Slide>
  );
}
