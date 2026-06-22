import { Slide, ChatWall } from "@/components/kit";

export default function SlideChatLink() {
  return (
    <Slide>
      <div className="grid grid-cols-[1.1fr_1fr] gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[5vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">Michael — go ahead and drop the link now.</h1>
          <p className="mt-[3vh] text-[2.2vw] text-muted max-w-[34vw] [text-wrap:pretty]">Free access while we're live. Tap it and you're in.</p>
          <div className="mt-[3vh] font-mono text-[1.9vw] tracking-[0.12em] text-primary">www.findbettertrades.com/big</div>
        </div>
        <ChatWall
          messages={[
            { name: "Michael", text: "Here's the link everyone 👇 www.findbettertrades.com/big", host: true },
            { name: "Sandra", text: "got it, thank you!!" },
            { name: "Dave T.", text: "claiming now 🙌" },
            { name: "Jenn", text: "appreciate you Ben" },
            { name: "Carlos", text: "in! 🔥" },
          ]}
        />
      </div>
    </Slide>
  );
}
