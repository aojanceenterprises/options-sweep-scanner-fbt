import { Slide } from "@/components/kit";

export default function Slide125() {
  return (
    <Slide>
      <div className="w-full max-w-[68vw] mx-auto flex flex-col items-center text-center">
        <h1 className="font-display font-black text-[6vw] leading-[1.0] tracking-tight text-text [text-wrap:balance]">Full access — free</h1>
        <p className="mt-[4vh] text-[2.4vw] leading-snug text-muted [text-wrap:pretty]">Today, you get the entire Big Dipper system — completely free. And on the very next page, you'll see how to lock in a full <span className="text-text font-semibold">2 years</span> for a one-time <span className="text-accent font-semibold">$497</span>.</p>
      </div>
    </Slide>
  );
}
