import { Slide, Kicker, Fill } from "@/components/kit";

export default function Slide090() {
  return (
    <Slide>
      <Kicker>THE BODY · 090</Kicker>
      <div className="flex-1 grid grid-cols-[1fr_1.2fr] gap-[4vw] items-center">
        <div>
          <h1 className="font-display font-black text-[4.4vw] leading-[1.05] tracking-tight text-text [text-wrap:balance]">The headlines screamed panic</h1>
          
        </div>
        <div className="aspect-video w-full rounded-2xl bg-card flex items-center justify-center" style={{ border: "1px solid #ef444455", boxShadow: "0 0 50px #ef444422" }}>
          <Fill>[ real news headline ]</Fill>
        </div>
      </div>
    </Slide>
  );
}
