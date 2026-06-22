import { Slide } from "@/components/kit";

export default function Slide002() {
  return (
    <Slide>
      <div className="max-w-[72vw] mx-auto rounded-2xl bg-card/80 border border-white/10 p-[5vh] text-center">
        <h1 className="font-display font-black text-[3.6vw] tracking-tight text-text">Quick heads-up</h1>
        <div className="mt-[2.5vh] text-[1.7vw] leading-relaxed text-muted space-y-[1.4vh]">
          <p>Trading involves substantial risk and isn't suitable for everyone — you can lose some or all of your capital. Nothing here is financial advice or a recommendation to buy or sell any security.</p>
          <p>Examples and signals reflect our own track record. Past performance does not guarantee future results. Always do your own research and consider speaking with a licensed financial professional.</p>
        </div>
      </div>
    </Slide>
  );
}
