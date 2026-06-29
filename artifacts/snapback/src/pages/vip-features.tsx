import { useIsVip, useAuth } from "@/lib/auth";
import { Lock, Zap, Star, ChevronRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "wouter";

const VIP_FEATURES = [
  {
    title: "Options Signal Card",
    desc: "Every active setup shows the exact call option to consider — contract, entry price, estimated current value, and projected gain. Live updated.",
    preview: "Shown blurred on each active ticker detail page.",
  },
  {
    title: "AI Outlook (Gemini)",
    desc: "Tap any active ticker to get a real-time AI analysis of the setup — why the Dip fired, what the chart says, and what to watch.",
    preview: "Visible but locked on the ticker detail page.",
  },
  {
    title: "BDT Blitz",
    desc: "Short-dated weekly option play — a separate, higher-leverage contract tied to the same setup. Strike, expiry, and entry delivered alongside the standard call.",
    preview: null,
  },
  {
    title: "Little Dipper signals",
    desc: "A curated shortlist of the highest-conviction setups from the 70+ ticker universe. Fewer signals, higher selectivity.",
    preview: "Shown masked on the watchlist.",
  },
  {
    title: "The Lab",
    desc: "Run the BDT strategy on any ticker yourself — backtest results, win rate, and signal history for tickers outside the standard watchlist.",
    preview: "Locked behind VIP on the Lab page.",
  },
];

export default function VipFeatures() {
  const isVip = useIsVip();
  const { user } = useAuth();
  const isStandard = user?.tier === "standard";

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 bg-amber-500/15 border border-amber-500/30 rounded-full px-4 py-1.5">
          <Star className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-mono text-xs font-bold text-amber-400 tracking-widest">BIG DIPPER VIP</span>
        </div>
        <h1 className="font-mono font-black text-3xl tracking-tighter">
          {isVip ? "YOUR VIP FEATURES" : "WHAT VIP UNLOCKS"}
        </h1>
        {!isVip && (
          <p className="font-mono text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
            {isStandard
              ? "You have 2-year access. VIP adds the option plays, AI analysis, and the Lab on top of everything you already have."
              : "Everything in the standard plan, plus options signals, AI outlook, and more."}
          </p>
        )}
      </div>

      {/* Feature list */}
      <div className="space-y-3">
        {VIP_FEATURES.map(f => (
          <Card key={f.title} className="bg-card/60 border-border">
            <CardContent className="p-5 flex items-start gap-4">
              <div className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${isVip ? "bg-amber-500/20 border border-amber-500/30" : "bg-muted border border-border"}`}>
                {isVip
                  ? <Check className="w-3.5 h-3.5 text-amber-400" />
                  : <Lock className="w-3 h-3 text-muted-foreground" />
                }
              </div>
              <div className="space-y-1 min-w-0">
                <div className="font-mono font-bold text-sm text-foreground">{f.title}</div>
                <div className="font-mono text-xs text-muted-foreground leading-relaxed">{f.desc}</div>
                {f.preview && !isVip && (
                  <div className="font-mono text-[10px] text-amber-400/60 mt-1 flex items-center gap-1">
                    <ChevronRight className="w-3 h-3 shrink-0" />
                    {f.preview}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* CTA or all-good */}
      {isVip ? (
        <div className="text-center space-y-2">
          <div className="font-mono text-xs text-amber-400 font-bold tracking-widest">ALL FEATURES UNLOCKED</div>
          <Link href="/" className="font-mono text-xs text-muted-foreground hover:text-primary transition-colors">
            Back to Dashboard →
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <Button
            className="w-full font-mono font-bold bg-amber-500 hover:bg-amber-400 text-black h-12 text-sm tracking-wide"
            onClick={() => window.open(
              "http://www.findbettertrades.com/vipupgrade?utm_campaign=bigdipper&utm_source=big-dipper-vip-features-page&utm_medium=sup",
              "_blank"
            )}
          >
            <Zap className="w-4 h-4 mr-2" />
            UPGRADE TO VIP
          </Button>
          <p className="font-mono text-[10px] text-center text-muted-foreground/50">
            One-time purchase — access granted to your email instantly
          </p>
        </div>
      )}
    </div>
  );
}
