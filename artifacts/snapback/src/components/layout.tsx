import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Activity, LayoutDashboard, List, Target, FlaskConical, Zap, Lock, LogOut, BarChart2, Shield } from "lucide-react";
import { useGetDashboardSummary } from "@workspace/api-client-react";
import { cn, formatDate } from "@/lib/utils";
import { useAuth, useIsVip, useTrialDaysLeft } from "@/lib/auth";
import type { UserTier } from "@/lib/auth";

function tierLabel(tier: UserTier): string {
  switch (tier) {
    case "lifetime": return "LIFETIME VIP";
    case "pro":      return "VIP";
    case "standard": return "2-YEAR ACCESS";
    case "free":     return "FREE TRIAL";
    default:         return "NO ACCESS";
  }
}

// Minutes until the next auto-scan (:00 or :30 of every market hour).
function getNextScanCountdown(): string {
  const now = new Date();
  const m = now.getMinutes();
  const s = now.getSeconds();
  const secsToNext = m < 30 ? (30 - m) * 60 - s : (60 - m) * 60 - s;
  const minsLeft = Math.ceil(secsToNext / 60);
  return minsLeft <= 1 ? "<1m" : `${minsLeft}m`;
}

function useNextScanCountdown(): string {
  const [countdown, setCountdown] = useState(getNextScanCountdown);
  useEffect(() => {
    const id = setInterval(() => setCountdown(getNextScanCountdown()), 30_000);
    return () => clearInterval(id);
  }, []);
  return countdown;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: summary } = useGetDashboardSummary();
  const { user, logout } = useAuth();
  const isVip = useIsVip();
  const trialDaysLeft = useTrialDaysLeft();
  const nextScan = useNextScanCountdown();

  const isAdmin = user?.email === import.meta.env.VITE_ADMIN_EMAIL;

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, vip: false },
    { href: "/tickers", label: "Watchlist", icon: List, vip: false },
    { href: "/signals", label: "BDT Setups", icon: Target, vip: false },
    { href: "/stats", label: "Performance", icon: BarChart2, vip: false },
    { href: "/lab", label: "Lab", icon: FlaskConical, vip: true },
    ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: Shield, vip: false }] : []),
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  return (
    <div className="flex h-screen text-foreground overflow-hidden">

      {/* ── Desktop sidebar (hidden on mobile) ── */}
      <aside className="hidden md:flex w-64 bg-sidebar border-r border-sidebar-border flex-col shrink-0">
        <div className="p-6">
          <Link href="/" className="flex items-center gap-3 text-primary">
            <Activity className="w-8 h-8" />
            <span className="font-mono font-bold text-xl tracking-tighter">B.D.T</span>
          </Link>
        </div>

        <nav className="flex-1 px-4 space-y-1">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <span className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md font-mono text-sm cursor-pointer transition-colors",
                isActive(item.href)
                  ? "bg-primary/10 text-primary"
                  : "text-sidebar-foreground hover:bg-sidebar-accent"
              )}>
                <item.icon className="w-4 h-4" />
                <span className="flex-1">{item.label}</span>
                {item.vip && !isVip && <Lock className="w-3 h-3 text-amber-400/60" />}
                {item.vip && isVip && <Zap className="w-3 h-3 text-amber-400" />}
              </span>
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-sidebar-border space-y-3">
          {/* User tier indicator */}
          {user && (
            <div className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-md border font-mono text-xs",
              isVip
                ? "bg-amber-500/10 border-amber-500/40 text-amber-400"
                : "bg-primary/5 border-primary/20 text-primary/70"
            )}>
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-bold truncate">{tierLabel(user.tier)}</div>
                {trialDaysLeft !== null && (
                  <div className="text-[10px] text-amber-400/80">{trialDaysLeft}d trial remaining</div>
                )}
                {user.tier === "free" && (
                  <a
                    href="http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page-sidebar&utm_medium=sup"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block mt-1 text-xs font-black text-amber-400 hover:text-amber-300 transition-colors tracking-wide"
                  >
                    ⚡ GET 2 YEARS NOW →
                  </a>
                )}
                {user.tier === "standard" && (
                  <a
                    href="http://www.findbettertrades.com/vipupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page-sidebar-vip&utm_medium=sup"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block mt-1 text-xs font-black text-amber-400 hover:text-amber-300 transition-colors tracking-wide"
                  >
                    ⚡ UPGRADE TO VIP →
                  </a>
                )}
              </div>
              <span className={cn(
                "w-2 h-2 rounded-full shrink-0",
                isVip ? "bg-amber-400" : "bg-primary/50"
              )} />
            </div>
          )}

          {/* System status — auto-scan cadence, no manual trigger */}
          <div className="text-xs font-mono text-muted-foreground flex flex-col gap-1">
            <span>SYS.STATUS: <span className="text-green-500">ONLINE</span></span>
            <span>LAST_SCAN: {summary ? formatDate(summary.lastScanned) : "WAIT"}</span>
            <span>NEXT_SCAN: <span className="text-primary/80">{nextScan}</span></span>
          </div>

          {/* Logout */}
          {user && (
            <button
              onClick={logout}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md font-mono text-xs border border-border text-muted-foreground hover:border-destructive/40 hover:text-destructive transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>LOG OUT</span>
            </button>
          )}
        </div>
      </aside>

      {/* ── Mobile + Main content wrapper ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* ── Mobile top header (hidden on desktop) ── */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-sidebar border-b border-sidebar-border shrink-0">
          <Link href="/" className="flex items-center gap-2 text-primary">
            <Activity className="w-6 h-6" />
            <span className="font-mono font-bold text-lg tracking-tighter">B.D.T</span>
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-end font-mono text-[10px] text-muted-foreground leading-tight">
              <span className="text-green-500">● ONLINE</span>
              <span>SCAN: {nextScan}</span>
            </div>
          </div>
        </header>

        {/* ── Page content ── */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-4 md:p-8 max-w-7xl mx-auto pb-24 md:pb-8">
            {children}
          </div>
        </main>

        {/* ── Mobile bottom nav (hidden on desktop) ── */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 flex bg-sidebar border-t border-sidebar-border">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href} className="flex-1">
              <span className={cn(
                "flex flex-col items-center justify-center gap-1 py-3 text-xs font-mono cursor-pointer transition-colors",
                isActive(item.href)
                  ? "text-primary"
                  : "text-muted-foreground"
              )}>
                <item.icon className="w-5 h-5" />
                {item.label === "BDT Setups" ? "Setups" : item.label}
              </span>
            </Link>
          ))}
        </nav>

      </div>
    </div>
  );
}
