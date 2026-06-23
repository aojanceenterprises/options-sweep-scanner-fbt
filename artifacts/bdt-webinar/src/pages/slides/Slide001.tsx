import { BigDipper, Slide } from "@/components/kit";
import benPhoto from "@assets/headshot_1782217914577.png";
import bdtLogo from "@assets/big_dipper_trades_transparent_1782156282988.png";

export default function Slide001() {
  return (
    <Slide pad={false} showDipper={false} showCamera={false}>
      <div className="h-full w-full grid grid-rows-[auto_1fr_auto]">
        {/* TOP BANNER */}
        <div className="anim-fade d1 border-b border-white/10 bg-black/55 px-[6vw] py-[2.6vh] text-center backdrop-blur-sm">
          <h1 className="font-display font-black uppercase tracking-tight leading-[1.04] text-[4.1vw] [text-wrap:balance]">
            <span className="block text-text">
              Claim Your{" "}
              <span className="relative text-[#f59e0b]">
                Free
                <span className="absolute left-0 -bottom-[0.3vh] h-[0.5vh] w-full rounded-full bg-[#f59e0b]" />
              </span>{" "}
              Access To
            </span>
            <span className="block text-primary italic">Big Dipper Trades Today</span>
          </h1>
        </div>

        {/* MIDDLE — logo + founder card */}
        <div className="relative grid grid-cols-[1.1fr_1fr] items-center gap-[3vw] px-[6vw] overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(55% 60% at 36% 50%, rgba(34,211,238,0.22), transparent 72%)",
            }}
          />
          <BigDipper className="pointer-events-none absolute right-[1vw] top-[3vh] w-[24vw] opacity-[0.12]" />

          <div className="relative flex items-center justify-center">
            <img
              src={bdtLogo}
              alt="Big Dipper Trades"
              className="w-[38vw] max-h-[36vh] object-contain anim-rise d2"
              style={{ filter: "drop-shadow(0 0 50px rgba(34,211,238,0.6))" }}
            />
          </div>

          <div className="relative flex flex-col items-center justify-center anim-rise d2">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(46% 46% at 50% 42%, rgba(34,211,238,0.28), transparent 70%)",
              }}
            />
            <img
              src={benPhoto}
              alt="Ben Losier, founder of FindBetterTrades"
              className="relative w-[24vw] max-h-[52vh] object-contain"
              style={{ filter: "drop-shadow(0 18px 40px rgba(0,0,0,0.55))" }}
            />
            <div className="relative mt-[1.4vh] text-center">
              <div className="font-display font-black text-[1.9vw] leading-tight text-text">
                Ben Losier
              </div>
              <div className="font-mono text-[1vw] tracking-[0.28em] uppercase text-primary">
                Founder · FindBetterTrades.com
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM BAND */}
        <div className="anim-fade d2 border-t border-white/10 bg-black/55 px-[5vw] py-[3vh] text-center backdrop-blur-sm">
          <p className="text-[2.05vw] leading-snug text-text [text-wrap:balance]">
            Come see the dip-and-rip system that watches{" "}
            <span className="font-black text-primary">70+ tickers</span> for{" "}
            <span className="font-black text-text underline decoration-primary decoration-2 underline-offset-[5px]">
              YOU
            </span>{" "}
            — so it catches the setup the moment fear turns to a rip, and{" "}
            <span className="font-black text-text">you</span> never have to sit and
            stare at charts all day.
          </p>
          <p className="mt-[1.6vh] text-[2.05vw] leading-snug text-muted [text-wrap:balance]">
            <span className="font-black text-text">PLUS:</span> unlock full access —{" "}
            <span className="font-black text-[#f59e0b]">today</span> — with{" "}
            <span className="underline decoration-[#f59e0b] decoration-2 underline-offset-4">
              no payment necessary
            </span>
            .
          </p>
        </div>
      </div>
    </Slide>
  );
}
