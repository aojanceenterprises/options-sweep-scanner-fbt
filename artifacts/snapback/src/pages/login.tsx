import { useState } from "react";
import { Zap, Lock, Mail, ArrowRight, ChevronRight } from "lucide-react";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StarfieldBg } from "@/components/starfield-bg";

const TIERS = [
  {
    name: "Big Dipper Signals",
    features: [
      "10 best-performing tickers — META, KTOS, CRM, WMT, COST & more",
      "Live dip-zone alerts",
      "Sector Radar — know which zones are hot",
      "Win rate tracking & tier system",
    ],
  },
  {
    name: "Big Dipper VIP",
    highlight: true,
    features: [
      "All 40+ tickers — more dips, more opportunities",
      "Full signal history with P&L breakdown",
      "Outlook on every ticker",
      "Options recommendation card",
      "The Lab — run the BDT strategy on any ticker",
      "Private Telegram signals channel — instant alerts on every new Dip",
    ],
  },
];

export default function Login() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const [, navigate] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError("");
    const result = await login(email.trim());
    setLoading(false);
    if (result.ok) {
      navigate("/");
    } else {
      setError(result.error ?? "Login failed");
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-foreground relative overflow-hidden">
      <StarfieldBg />

      {/* Header */}
      <header className="relative z-10 flex items-center p-6">
        <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-12 w-auto" />
      </header>

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-12">

        {/* Hero */}
        <div className="text-center space-y-3 mb-10 max-w-lg">
          <div className="font-mono text-xs text-primary/70 tracking-widest uppercase">
            Big Dipper Trades
          </div>
          <h1 className="font-mono font-black text-4xl md:text-5xl tracking-tighter leading-none">
            TRADE THE DIP.
            <br />
            <span className="text-primary">RIDE THE SNAP.</span>
          </h1>
          <p className="font-mono text-sm text-muted-foreground leading-relaxed max-w-sm mx-auto">
            Professional trading signal dashboard. The Snapback dip strategy on 30-minute bars — live signals, AI insight, full trade history.
          </p>
        </div>

        {/* Tier cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl mb-10">
          {TIERS.map(tier => (
            <div
              key={tier.name}
              className={`rounded-xl border p-5 space-y-3 ${
                tier.highlight
                  ? "border-amber-500/50 bg-amber-500/5 shadow-[0_0_20px_rgba(245,158,11,0.08)]"
                  : "border-border bg-card/40"
              }`}
            >
              <div className="flex items-center gap-2">
                {tier.highlight
                  ? <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                  : <Lock className="w-4 h-4 text-primary/60 shrink-0" />
                }
                <span className={`font-mono font-bold text-sm ${tier.highlight ? "text-amber-400" : "text-foreground"}`}>
                  {tier.name}
                </span>
              </div>
              <ul className="space-y-1.5">
                {tier.features.map(f => (
                  <li key={f} className="flex items-start gap-2 font-mono text-xs text-muted-foreground">
                    <ChevronRight className={`w-3 h-3 shrink-0 mt-0.5 ${tier.highlight ? "text-amber-400" : "text-primary/50"}`} />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Login form */}
        <div className="w-full max-w-sm space-y-4">
          <div className="text-center space-y-1">
            <h2 className="font-mono font-bold text-xl tracking-tight">ENTER YOUR EMAIL</h2>
            <p className="font-mono text-xs text-muted-foreground">
              Enter the email you used to sign up.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pl-10 font-mono h-12 text-base bg-card/80 border-border focus:border-primary"
                autoComplete="email"
                disabled={loading}
              />
            </div>

            {error && (
              <div className="font-mono text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded px-3 py-2">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading || !email.trim()}
              className="w-full h-12 font-mono font-bold bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="animate-spin border-2 border-primary-foreground/40 border-t-primary-foreground rounded-full w-4 h-4" />
                  CHECKING...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  ACCESS DASHBOARD
                  <ArrowRight className="w-4 h-4" />
                </span>
              )}
            </Button>
          </form>

          <p className="font-mono text-[10px] text-muted-foreground/40 text-center">
            Don't have an account?{" "}
            <a
              href="https://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page--trialexpired&utm_medium=sup"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary/60 underline underline-offset-2 hover:text-primary"
            >
              Sign up here
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
