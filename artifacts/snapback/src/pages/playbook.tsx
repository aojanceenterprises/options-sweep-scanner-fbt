import { BookOpen, TrendingUp, Star, ArrowRight, ShieldCheck, Zap, Flame } from "lucide-react";
import setupImg from "@assets/image_1782310490316.png";
import optionImg from "@assets/image_1782310515712.png";
import blitzImg from "@assets/image_1782310527020.png";
import xluImg from "@assets/image_1782310571153.png";
import { cn } from "@/lib/utils";

const APPROACHES = [
  {
    id: "conservative",
    label: "CONSERVATIVE",
    name: "The Shares",
    color: "cyan",
    borderColor: "border-primary/40",
    bgColor: "bg-primary/5",
    textColor: "text-primary",
    glowColor: "rgba(34,211,238,0.12)",
    icon: ShieldCheck,
    img: setupImg,
    imgAlt: "BDT Setup card — XLU shares",
    headline: "Buy the stock. Set it and walk away.",
    what: "You buy the underlying shares at the exact entry price the system flags. No options complexity — just the stock.",
    how: [
      "Alert fires → buy XLU at $44.81",
      "Take-profit pre-calculated: $45.8854 (+2.4%)",
      "Stop-loss pre-calculated: $42.1214 (−5.9%)",
      "Set both orders. Walk away. The system tracks it.",
    ],
    risk: "Lowest risk. Loss limited to stop-loss. No time decay.",
    example: { entry: "$44.81", tp: "$45.8854", sl: "$42.1214", upside: "+2.4%", downside: "−5.9%" },
  },
  {
    id: "balanced",
    label: "BALANCED",
    name: "BDT Option",
    color: "amber",
    borderColor: "border-amber-500/40",
    bgColor: "bg-amber-500/5",
    textColor: "text-amber-400",
    glowColor: "rgba(245,158,11,0.12)",
    icon: TrendingUp,
    img: optionImg,
    imgAlt: "BDT Option card — XLU $45 Call",
    headline: "Same alert. The stock +0.78%. The option +61%.",
    what: "The dashboard identifies an in-the-money call option on the same signal. Real leverage, defined risk — you can't lose more than the premium.",
    how: [
      "Alert fires → buy XLU $45 Call (07/24/2026)",
      "Option entry: $0.67 when signal fired",
      "Now trading ~$1.08 — already +61.2%",
      "At take-profit target: projects ~+36.7%",
    ],
    risk: "Moderate. Defined risk (premium only). Subject to time decay — use 25–65 DTE contracts.",
    example: { entry: "$0.67", now: "~$1.08", atTp: "~+36.7%", gain: "+61.2%", expiry: "07/24/2026" },
  },
  {
    id: "aggressive",
    label: "AGGRESSIVE",
    name: "BDT BLITZ",
    color: "violet",
    borderColor: "border-violet-500/40",
    bgColor: "bg-violet-500/5",
    textColor: "text-violet-400",
    glowColor: "rgba(139,92,246,0.12)",
    icon: Flame,
    img: blitzImg,
    imgAlt: "BDT Blitz card — XLU $45 Call 9 DTE",
    headline: "Short fuse. Max leverage. Already +15% in days.",
    what: "A short-dated (7–14 DTE) call for maximum pop on fast-moving setups. Higher risk, higher reward — for aggressive traders only.",
    how: [
      "Alert fires → buy XLU $45 Call (07/03/2026), 9 DTE",
      "Entry ~$1.20 at signal",
      "Now ~$1.38 — already +15.2% in days",
      "Cut loss if ≤ $0.60 (−50% of entry)",
    ],
    risk: "Highest risk. Short time window. Can expire worthless if move is too slow.",
    example: { entry: "~$1.20", now: "~$1.38", pnl: "+15.2%", dte: "9 DTE", cutLoss: "≤$0.60" },
  },
];

function ConservativeDetail({ ex }: { ex: typeof APPROACHES[0]["example"] }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-xs font-mono">
      <div className="bg-background/60 rounded-lg p-2.5 border border-border">
        <div className="text-muted-foreground tracking-widest text-[9px]">ENTRY</div>
        <div className="text-foreground font-bold mt-0.5">{"entry" in ex ? ex.entry : ""}</div>
      </div>
      <div className="bg-green-500/10 rounded-lg p-2.5 border border-green-500/30">
        <div className="text-muted-foreground tracking-widest text-[9px]">TAKE PROFIT</div>
        <div className="text-green-400 font-bold mt-0.5">{"tp" in ex ? ex.tp : ""}</div>
        <div className="text-green-400/60 text-[9px]">{"upside" in ex ? ex.upside : ""}</div>
      </div>
      <div className="bg-red-500/10 rounded-lg p-2.5 border border-red-500/30">
        <div className="text-muted-foreground tracking-widest text-[9px]">STOP LOSS</div>
        <div className="text-red-400 font-bold mt-0.5">{"sl" in ex ? ex.sl : ""}</div>
        <div className="text-red-400/60 text-[9px]">{"downside" in ex ? ex.downside : ""}</div>
      </div>
    </div>
  );
}

function BalancedDetail({ ex }: { ex: typeof APPROACHES[1]["example"] }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-xs font-mono">
      <div className="bg-background/60 rounded-lg p-2.5 border border-border">
        <div className="text-muted-foreground tracking-widest text-[9px]">ENTRY</div>
        <div className="text-foreground font-bold mt-0.5">{"entry" in ex ? ex.entry : ""}</div>
        <div className="text-muted-foreground text-[9px]">when fired</div>
      </div>
      <div className="bg-green-500/10 rounded-lg p-2.5 border border-green-500/30">
        <div className="text-muted-foreground tracking-widest text-[9px]">NOW</div>
        <div className="text-green-400 font-bold mt-0.5">{"now" in ex ? ex.now : ""}</div>
        <div className="text-green-400/60 text-[9px]">{"gain" in ex ? ex.gain : ""}</div>
      </div>
      <div className="bg-green-500/10 rounded-lg p-2.5 border border-green-500/30">
        <div className="text-muted-foreground tracking-widest text-[9px]">AT TARGET</div>
        <div className="text-green-400 font-bold mt-0.5">{"atTp" in ex ? ex.atTp : ""}</div>
        <div className="text-muted-foreground text-[9px]">{"expiry" in ex ? ex.expiry : ""}</div>
      </div>
    </div>
  );
}

function AggressiveDetail({ ex }: { ex: typeof APPROACHES[2]["example"] }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-xs font-mono">
      <div className="bg-background/60 rounded-lg p-2.5 border border-border">
        <div className="text-muted-foreground tracking-widest text-[9px]">ENTRY</div>
        <div className="text-foreground font-bold mt-0.5">{"entry" in ex ? ex.entry : ""}</div>
        <div className="text-muted-foreground text-[9px]">{"dte" in ex ? ex.dte : ""}</div>
      </div>
      <div className="bg-green-500/10 rounded-lg p-2.5 border border-green-500/30">
        <div className="text-muted-foreground tracking-widest text-[9px]">P&L</div>
        <div className="text-green-400 font-bold mt-0.5">{"pnl" in ex ? ex.pnl : ""}</div>
        <div className="text-green-400/60 text-[9px]">{"now" in ex ? `now ${ex.now}` : ""}</div>
      </div>
      <div className="bg-red-500/10 rounded-lg p-2.5 border border-red-500/30">
        <div className="text-muted-foreground tracking-widest text-[9px]">CUT LOSS IF</div>
        <div className="text-red-400 font-bold mt-0.5">{"cutLoss" in ex ? ex.cutLoss : ""}</div>
        <div className="text-red-400/60 text-[9px]">−50% of entry</div>
      </div>
    </div>
  );
}

export default function Playbook() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-1">
          B.D.T // PLAYBOOK
        </div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight flex items-center gap-2.5">
          <BookOpen className="w-6 h-6 text-primary" />
          Three Trade Playbook
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5 max-w-2xl">
          One signal. Three ways to trade it. Below is a real live XLU trade broken down across all three approaches — from shares to options to the BLITZ.
        </p>
      </div>

      {/* Featured signal banner */}
      <div className="bg-card border border-primary/30 rounded-xl p-4 md:p-5" style={{ boxShadow: "0 0 40px rgba(34,211,238,0.06)" }}>
        <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1.5">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span className="text-[10px] font-mono text-amber-400 tracking-widest">LITTLE DIPPER · VIP SIGNAL · T5 APEX</span>
            </div>
            <div className="font-black text-xl md:text-2xl tracking-tight">XLU — Utilities Select Sector SPDR</div>
            <div className="text-sm text-muted-foreground mt-1 font-mono">
              Entry flagged: Jun 18, 9:30 AM ET · All 4 BD Engine conditions confirmed
            </div>
          </div>
          <div className="flex gap-6 font-mono">
            <div className="text-center">
              <div className="text-[9px] text-muted-foreground tracking-widest">ENTRY</div>
              <div className="text-lg font-black text-foreground">$44.81</div>
            </div>
            <div className="text-center">
              <div className="text-[9px] text-muted-foreground tracking-widest">TARGET</div>
              <div className="text-lg font-black text-green-400">$45.89</div>
            </div>
            <div className="text-center">
              <div className="text-[9px] text-muted-foreground tracking-widest">STOP</div>
              <div className="text-lg font-black text-red-400">$42.12</div>
            </div>
            <div className="text-center">
              <div className="text-[9px] text-muted-foreground tracking-widest">WIN RATE</div>
              <div className="text-lg font-black text-primary">85.7%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Three approach cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-5">
        {APPROACHES.map((a, i) => (
          <div
            key={a.id}
            className={cn("bg-card border rounded-xl overflow-hidden flex flex-col", a.borderColor)}
            style={{ boxShadow: `0 0 30px ${a.glowColor}` }}
          >
            {/* Card header */}
            <div className={cn("px-4 py-3 border-b", a.bgColor, a.borderColor)}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <a.icon className={cn("w-4 h-4", a.textColor)} />
                  <span className={cn("text-[10px] font-mono tracking-widest font-bold", a.textColor)}>{a.label}</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">APPROACH {i + 1}</span>
              </div>
              <div className="font-black text-base mt-1 tracking-tight">{a.name}</div>
            </div>

            {/* Screenshot */}
            <div className="p-3">
              <img
                src={a.img}
                alt={a.imgAlt}
                className={cn("w-full rounded-lg border", a.borderColor)}
              />
            </div>

            {/* Content */}
            <div className="px-4 pb-4 flex flex-col gap-4 flex-1">
              <p className="text-sm font-semibold tracking-tight leading-tight">{a.headline}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{a.what}</p>

              {/* How it works */}
              <div>
                <div className="text-[9px] font-mono tracking-widest text-muted-foreground mb-2">HOW IT WORKS</div>
                <ul className="space-y-1.5">
                  {a.how.map((step, si) => (
                    <li key={si} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <ArrowRight className={cn("w-3 h-3 shrink-0 mt-0.5", a.textColor)} />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Live numbers */}
              <div>
                <div className="text-[9px] font-mono tracking-widest text-muted-foreground mb-2">LIVE NUMBERS · XLU</div>
                {i === 0 && <ConservativeDetail ex={a.example} />}
                {i === 1 && <BalancedDetail ex={a.example} />}
                {i === 2 && <AggressiveDetail ex={a.example} />}
              </div>

              {/* Risk label */}
              <div className={cn("rounded-lg p-2.5 text-[10px] font-mono leading-relaxed mt-auto", a.bgColor)}>
                <span className={cn("font-bold", a.textColor)}>RISK: </span>
                <span className="text-muted-foreground">{a.risk}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Full trade view */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-3">FULL TRADE VIEW · XLU TICKER DETAIL</div>
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-lg shadow-black/20 max-w-3xl">
          <img
            src={xluImg}
            alt="XLU full ticker detail — live trade with all three approaches"
            className="w-full block"
          />
          <div className="p-4 border-t border-border">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span className="font-mono font-bold text-sm">XLU · T5 APEX · Little Dipper VIP Signal</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              The ticker detail page shows all three trade approaches simultaneously — the BDT Setup (shares), BDT Option (ITM call), and BDT Blitz (short-dated) — all derived from the same signal. The BD Engine panel confirms all 4 conditions are locked in.
            </p>
          </div>
        </div>
      </div>

      {/* Reminder */}
      <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-4 text-xs font-mono text-amber-400/80 max-w-3xl">
        <span className="font-bold text-amber-400">REMEMBER: </span>
        All three approaches trigger from the same signal. You choose based on your risk tolerance and account size. Conservative = lowest risk. BLITZ = highest risk, highest reward if the move is fast. Never risk more than you can afford to lose on any single trade.
      </div>
    </div>
  );
}
