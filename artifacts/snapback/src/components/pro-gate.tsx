import { cn } from "@/lib/utils";
import { Lock, Zap, ChevronRight } from "lucide-react";
import { useProTier } from "@/lib/pro-tier";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

// ─── What Pro unlocks ─────────────────────────────────────────────────────────
const PRO_FEATURES = [
  "Private Telegram signals channel — instant alerts on every new Dip",
  "All 40+ tickers — more dips, more opportunities",
  "Full signal history with P&L breakdown",
  "Outlook on every ticker",
  "Options recommendation card",
  "Lab — run the BDT strategy on any ticker",
];

// ─── Inline blur paywall (for ticker cards, etc.) ─────────────────────────────

export function ProBlur({
  children,
  className,
  label = "PRO",
}: {
  children: React.ReactNode;
  className?: string;
  label?: string;
}) {
  const { isPro } = useProTier();
  if (isPro) return <>{children}</>;

  return (
    <div className={cn("relative overflow-hidden rounded-lg", className)}>
      <div className="blur-sm pointer-events-none select-none opacity-60">
        {children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/30 backdrop-blur-[2px]">
        <div className="flex items-center gap-1.5 bg-amber-500/20 border border-amber-500/40 rounded-full px-3 py-1">
          <Lock className="w-3 h-3 text-amber-400" />
          <span className="font-mono text-xs font-bold text-amber-400">{label}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Full-page Pro paywall ─────────────────────────────────────────────────────

export function ProPaywall({ feature, vipOnly = false }: { feature: string; vipOnly?: boolean }) {
  const { user } = useAuth();
  // isFree = true when the feature is accessible at the standard (2-year) tier.
  // When vipOnly=true the feature requires VIP regardless — never mislead with "2-YEAR".
  const isFree = !vipOnly && (!user || user.tier === "free" || user.tier === "none");

  const upgradeUrl = isFree
    ? "http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page-pro-gate-free&utm_medium=sup"
    : "http://www.findbettertrades.com/vipupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page-pro-gate-vip&utm_medium=sup";

  const badgeLabel  = isFree ? "BIG DIPPER 2-YEAR ACCESS" : "BIG DIPPER VIP";
  const tierWord    = isFree ? "2-YEAR" : "VIP";
  const ctaLabel    = isFree ? "GET 2 YEARS ACCESS" : "UPGRADE TO VIP";
  const subLabel    = isFree ? "2-year access — granted to your email instantly" : "One-time purchase — access granted to your email instantly";

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 py-16 text-center space-y-8 animate-in fade-in duration-500">
      {/* Icon */}
      <div className="relative">
        <div className="w-20 h-20 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
          <Lock className="w-8 h-8 text-amber-400" />
        </div>
        <div className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-primary flex items-center justify-center">
          <Zap className="w-3.5 h-3.5 text-primary-foreground" />
        </div>
      </div>

      {/* Headline */}
      <div className="space-y-2">
        <div className="font-mono text-xs text-amber-400 tracking-widest">{badgeLabel}</div>
        <h2 className="font-mono font-black text-3xl tracking-tighter">
          {feature} IS A <span className="text-amber-400">{tierWord}</span> FEATURE
        </h2>
        <p className="font-mono text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
          Upgrade to access every ticker, the full signal history, Outlook, the Lab, and more.
        </p>
      </div>

      {/* Feature list */}
      <div className="w-full max-w-sm text-left space-y-2">
        {PRO_FEATURES.map(f => (
          <div key={f} className="flex items-start gap-2 font-mono text-xs text-muted-foreground">
            <ChevronRight className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            {f}
          </div>
        ))}
      </div>

      {/* CTA */}
      <div className="space-y-3 w-full max-w-sm">
        <Button
          className="w-full font-mono font-bold bg-amber-500 hover:bg-amber-400 text-black h-12 text-sm tracking-wide"
          onClick={() => window.open(upgradeUrl, "_blank")}
        >
          <Zap className="w-4 h-4 mr-2" />
          {ctaLabel}
        </Button>
        <p className="font-mono text-[10px] text-muted-foreground/50">
          {subLabel}
        </p>
      </div>
    </div>
  );
}

// ─── Pro badge (for nav + headers) ────────────────────────────────────────────

export function ProBadge({ className }: { className?: string }) {
  return (
    <span className={cn(
      "font-mono text-[9px] font-black tracking-widest px-1.5 py-0.5 rounded",
      "bg-amber-500/20 text-amber-400 border border-amber-500/30",
      className
    )}>
      PRO
    </span>
  );
}
