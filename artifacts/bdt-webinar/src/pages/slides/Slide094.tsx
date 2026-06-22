import { Slide, Kicker, Fill } from "@/components/kit";

export default function Slide094() {
  return (
    <Slide>
      <Kicker>THE BODY · 094</Kicker>
      <div className="flex-1 grid grid-cols-[1fr_1.2fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">This is what it feels like to never miss the bounce again</h1>
          
        </div>
        <div className="aspect-video w-full rounded-2xl bg-card flex items-center justify-center" style={{ border: "1px solid rgba(34,211,238,0.35)", boxShadow: "0 0 50px rgba(34,211,238,0.15)" }}>
          <Fill>[ full dashboard — live signals ]</Fill>
        </div>
      </div>
    </Slide>
  );
}
