import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, List, Target, FlaskConical, Zap, Lock, LogOut, BarChart2, Shield, MessageSquare, Star, X, HelpCircle, BookOpen, FileText, Bell, BellOff, type LucideIcon } from "lucide-react";
import bdtLogoSquare from "@assets/bigdipper_trades_square_1781626267274.png";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";
import { useGetDashboardSummary } from "@workspace/api-client-react";
import { cn, formatDate } from "@/lib/utils";
import { useAuth, useIsVip, useTrialDaysLeft, useHasAccess } from "@/lib/auth";
import type { UserTier } from "@/lib/auth";
import { useLiveAlerts } from "@/hooks/use-live-alerts";
import { useAlertSettings } from "@/hooks/use-alert-settings";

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
  const hasAccess = useHasAccess();
  const trialDaysLeft = useTrialDaysLeft();
  const nextScan = useNextScanCountdown();
  const { muted, toggleMuted } = useAlertSettings();

  // Global live-alert engine (toast + chime on new trades / closes / big movers).
  // Mounted once here so it fires on every authenticated page, not just one.
  useLiveAlerts();

  const [supportOpen, setSupportOpen]       = useState(false);
  const [supportRating, setSupportRating]   = useState(0);
  const [supportMsg, setSupportMsg]         = useState("");
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportDone, setSupportDone]       = useState(false);

  async function submitFeedback() {
    if (!supportRating || !supportMsg.trim() || supportSubmitting) return;
    setSupportSubmitting(true);
    try {
      await fetch("/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("bdt_session_token") ?? ""}`,
        },
        body: JSON.stringify({ rating: supportRating, message: supportMsg.trim() }),
      });
      setSupportDone(true);
    } finally {
      setSupportSubmitting(false);
    }
  }

  function closeSupport() {
    setSupportOpen(false);
    setSupportDone(false);
    setSupportRating(0);
    setSupportMsg("");
  }

  const isAdmin = user?.email === import.meta.env.VITE_ADMIN_EMAIL;

  const navItems: { href: string; label: string; shortLabel?: string; icon: LucideIcon; vip: boolean }[] = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, vip: false },
    { href: "/tickers", label: "Watchlist", icon: List, vip: false },
    { href: "/signals", label: "BDT Setups", shortLabel: "Setups", icon: Target, vip: false },
    { href: "/alerts", label: "Alerts", icon: Bell, vip: false },
    { href: "/stats", label: "Performance", icon: BarChart2, vip: false },
    { href: "/lab", label: "Lab", icon: FlaskConical, vip: true },
    { href: "/playbook", label: "Playbook", shortLabel: "Playbook", icon: BookOpen, vip: false },
    { href: "/manual", label: "Manual", shortLabel: "Manual", icon: FileText, vip: false },
    { href: "/help", label: "Help & Resources", shortLabel: "Help", icon: HelpCircle, vip: false },
    ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: Shield, vip: false }] : []),
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  return (
    <div className="flex h-screen text-foreground overflow-hidden">

      {/* ── Desktop sidebar (hidden on mobile) ── */}
      <aside className="hidden md:flex w-64 bg-sidebar border-r border-sidebar-border flex-col shrink-0">
        <div className="px-5 py-4">
          <Link href="/">
            <img src={bdtLogoSquare} alt="Big Dipper Trades" className="h-16 w-auto" />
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
                  <Link
                    href="/vip"
                    className="block mt-1 text-xs font-black text-amber-400 hover:text-amber-300 transition-colors tracking-wide"
                  >
                    ⚡ SEE VIP FEATURES →
                  </Link>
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

          {/* Live alert sound toggle */}
          {hasAccess && (
            <button
              onClick={toggleMuted}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md font-mono text-xs border border-border text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors"
              title={muted ? "Alert sound is off" : "Alert sound is on"}
            >
              {muted ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              <span>ALERTS: {muted ? "SOUND OFF" : "SOUND ON"}</span>
            </button>
          )}

          {/* Support / Feedback */}
          {user && (
            <button
              onClick={() => setSupportOpen(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md font-mono text-xs border border-border text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>SUPPORT / FEEDBACK</span>
            </button>
          )}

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
        <header className="md:hidden flex items-center justify-between px-4 py-2.5 bg-sidebar border-b border-sidebar-border shrink-0">
          <Link href="/">
            <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-9 w-auto" />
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
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          ))}
        </nav>

      </div>

      {/* ── Support / Feedback Modal ── */}
      {supportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-xl w-full max-w-md p-6 space-y-5 font-mono shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] text-muted-foreground tracking-widest mb-0.5">B.D.T</div>
                <h2 className="font-black text-lg tracking-tight">SUPPORT & FEEDBACK</h2>
              </div>
              <button onClick={closeSupport} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 text-xs">
              <div className="text-muted-foreground mb-1">Questions or issues? Email us at:</div>
              <a href="mailto:support@findbettertrades.com" className="text-primary font-bold hover:underline">
                support@findbettertrades.com
              </a>
            </div>

            {supportDone ? (
              <div className="text-center py-8 space-y-2">
                <div className="text-3xl">⭐</div>
                <div className="font-black text-green-400 tracking-widest">THANK YOU!</div>
                <div className="text-xs text-muted-foreground">Your feedback has been submitted.</div>
                <button onClick={closeSupport} className="mt-4 px-6 py-2 border border-border rounded-lg text-xs hover:border-primary/40 transition-colors">
                  CLOSE
                </button>
              </div>
            ) : (
              <>
                <div>
                  <div className="text-[10px] text-muted-foreground tracking-widest mb-3">RATE YOUR EXPERIENCE</div>
                  <div className="flex gap-2">
                    {[1,2,3,4,5].map(star => (
                      <button key={star} onClick={() => setSupportRating(star)} className="transition-transform hover:scale-110 active:scale-95">
                        <Star className={cn("w-8 h-8 transition-colors", star <= supportRating ? "text-amber-400 fill-amber-400" : "text-muted-foreground/20")} />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-muted-foreground tracking-widest mb-2">YOUR MESSAGE</div>
                  <textarea
                    value={supportMsg}
                    onChange={e => setSupportMsg(e.target.value)}
                    placeholder="Tell us about your experience, report an issue, or share a win..."
                    rows={4}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs resize-none focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/30 transition-colors"
                  />
                </div>

                <button
                  onClick={submitFeedback}
                  disabled={!supportRating || !supportMsg.trim() || supportSubmitting}
                  className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-black text-xs tracking-widest disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
                >
                  {supportSubmitting ? "SENDING..." : "SUBMIT FEEDBACK"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
