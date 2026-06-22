import { Slide, Kicker, Fill } from "@/components/kit";

export default function Slide096() {
  return (
    <Slide>
      <Kicker>THE OFFER · 096</Kicker>
      <div className="flex-1 grid grid-cols-[1fr_1.2fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">Introducing: the Big Dipper Dashboard</h1>
          <div className="mt-[3vh] text-[2.1vw] text-muted max-w-[32vw] space-y-[1vh]">
          <p>Full access — the same dashboard I use every day.</p>
        </div>
        </div>
        <div className="aspect-video w-full rounded-2xl bg-card flex items-center justify-center" style={{ border: "1px solid rgba(34,211,238,0.35)", boxShadow: "0 0 50px rgba(34,211,238,0.15)" }}>
          <Fill>[ the Big Dipper Dashboard ]</Fill>
        </div>
      </div>
    </Slide>
  );
}
