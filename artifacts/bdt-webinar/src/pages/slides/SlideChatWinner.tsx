import { Slide, ChatWall } from "@/components/kit";

export default function SlideChatWinner() {
  return (
    <Slide>
      <div className="grid grid-cols-[1.1fr_1fr] gap-[5vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.8vw] leading-[1.04] tracking-tight text-text [text-wrap:balance]">Hey Michael — pull up a recent one. Check this out.</h1>
          <p className="mt-[3vh] text-[2.2vw] text-muted max-w-[34vw] [text-wrap:pretty]">This is exactly the kind of setup the dashboard flags. Watch the chat light up.</p>
        </div>
        <ChatWall
          messages={[
            { name: "Greg", text: "oh that's clean 😮" },
            { name: "Tina", text: "the Dip meter called it again" },
            { name: "Marcus", text: "love this" },
            { name: "Ana", text: "wow that bounce 👀" },
            { name: "Steve", text: "this is some good stuff Ben" },
          ]}
        />
      </div>
    </Slide>
  );
}
