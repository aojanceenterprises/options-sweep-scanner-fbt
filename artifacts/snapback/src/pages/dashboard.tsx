import { useState } from "react";
import {
  useGetDashboardSummary,
  useListSignals,
  getGetDashboardSummaryQueryKey,
  getListSignalsQueryKey,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { SectorHeatmap } from "@/components/sector-heatmap";
import {
  Activity, Target, Zap, Trophy, ArrowRight,
  BarChart2, TrendingUp, TrendingDown, Clock, Star, ExternalLink
} from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { useTrialDaysLeft } from "@/lib/auth";
import { useProTier } from "@/lib/pro-tier";

const TELEGRAM_SIGNALS_URL = "https://t.me/+0LXgNTWHGGhmOTQx";

const TRIAL_UPGRADE_URL =
  "http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page-current-in-30-day-trial&utm_medium=sup";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function TickerLogo({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const [error, setError] = useState(false);
  if (error) {
    return (
      <div
        className="rounded-full bg-primary/20 flex items-center justify-center font-mono font-bold text-primary shrink-0"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.3) }}
      >
        {symbol.slice(0, 2)}
      </div>
    );
  }
  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}?format=png`}
      alt={symbol}
      width={size}
      height={size}
      className="rounded-full object-contain shrink-0 bg-white/5 p-0.5"
      onError={() => setError(true)}
    />
  );
}

function entryDate(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

// ─── Telegram Signals Banner (VIP only) ──────────────────────────────────────

function TelegramSignalsBanner() {
  const { isPro } = useProTier();
  if (!isPro) return null;

  return (
    <a
      href={TELEGRAM_SIGNALS_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center justify-between gap-4 rounded-xl border border-[#229ED9]/30 bg-[#229ED9]/5 px-5 py-4 transition-all hover:border-[#229ED9]/60 hover:bg-[#229ED9]/10"
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* Telegram icon */}
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#229ED9]/30 bg-[#229ED9]/10">
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-[#229ED9]" xmlns="http://www.w3.org/2000/svg">
            <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
          </svg>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-mono text-xs font-black tracking-[0.15em] text-[#229ED9]">SIGNALS</p>
            <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded border bg-[#229ED9]/15 text-[#229ED9] border-[#229ED9]/30 tracking-widest">VIP</span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">Get instant Telegram alerts when new Dip signals fire — join the private channel</p>
        </div>
      </div>
      <span className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-[#229ED9] px-4 py-2 text-sm font-bold text-white shadow shadow-[#229ED9]/20 transition group-hover:bg-[#229ED9]/80">
        JOIN <ExternalLink className="h-3.5 w-3.5" />
      </span>
    </a>
  );
}

// ─── Free Trial Banner ────────────────────────────────────────────────────────

function FreeTrialBanner() {
  const { user } = useAuth();
  const daysLeft = useTrialDaysLeft();
  if (user?.tier !== "free") return null;
  return (
    <a
      href={TRIAL_UPGRADE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center justify-between gap-4 rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-5 py-4 transition hover:border-cyan-400/60 hover:bg-cyan-500/10"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10">
          <Zap className="h-4 w-4 text-cyan-400" />
        </div>
        <div className="min-w-0">
          <p className="font-mono text-sm font-bold text-cyan-300">
            FREE TRIAL — {daysLeft !== null ? `${daysLeft} DAY${daysLeft !== 1 ? "S" : ""} LEFT` : "ACTIVE"}
          </p>
          <p className="text-xs text-slate-400">Unlock all 55+ tickers, Little Dipper VIP signals &amp; full trade history</p>
        </div>
      </div>
      <span className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-bold text-[#0a0f1e] shadow shadow-cyan-500/20 transition group-hover:bg-cyan-400">
        UPGRADE <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </a>
  );
}

// ─── Stat Cards ───────────────────────────────────────────────────────────────

function StatCard({
  title, value, sub, icon: Icon, loading, accent, href,
}: {
  title: string;
  value?: string | number | null;
  sub?: string;
  icon: React.ElementType;
  loading?: boolean;
  accent?: "amber" | "green" | "cyan" | "default";
  href?: string;
}) {
  const accentClasses = {
    amber: "border-amber-500/40 bg-amber-500/5 hover:border-amber-500/60",
    green: "border-green-500/30 bg-green-500/5 hover:border-green-500/60",
    cyan:  "border-cyan-500/30 bg-cyan-500/5 hover:border-cyan-500/60",
    default: "border-border/40 bg-card/60 hover:border-primary/40",
  }[accent ?? "default"];

  const valueClasses = {
    amber: "text-amber-400",
    green: "text-green-400",
    cyan:  "text-cyan-400",
    default: "text-foreground",
  }[accent ?? "default"];

  const iconClasses = {
    amber: "text-amber-400",
    green: "text-green-400",
    cyan:  "text-cyan-400",
    default: "text-muted-foreground",
  }[accent ?? "default"];

  const inner = (
    <div className={cn(
      "rounded-xl border p-5 flex flex-col gap-3 transition-all cursor-default",
      accentClasses,
      href && "cursor-pointer",
    )}>
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] text-muted-foreground/70 tracking-widest">{title}</span>
        <Icon className={cn("w-4 h-4", iconClasses)} />
      </div>
      {loading ? (
        <Skeleton className="h-10 w-20" />
      ) : (
        <div>
          <div className={cn("font-mono font-black text-4xl leading-none", valueClasses)}>{value ?? "—"}</div>
          {sub && <div className="font-mono text-[10px] text-muted-foreground/60 mt-1.5">{sub}</div>}
        </div>
      )}
    </div>
  );

  if (href) return <Link href={href}>{inner}</Link>;
  return inner;
}

// ─── Recent Signal Card ──────────────────────────────────────────────────────

function SignalCard({ signal }: { signal: any }) {
  const isBig = signal.signal_type === "big" || signal.signalType === "big";
  const status = signal.status as string;
  const isActive = status === "active";
  const isWon = status === "won";
  const isLost = status === "lost";
  const progress = signal.progressPercent ?? 0;
  const pnl = signal.pnlPercent ?? null;
  const pnlPositive = pnl !== null && pnl >= 0;

  return (
    <Link href={`/tickers/${signal.symbol}`}>
      <div className={cn(
        "rounded-xl border transition-all hover:bg-white/3 cursor-pointer group",
        isBig ? "border-cyan-500/50 bg-cyan-950/20" : "border-violet-500/40 bg-violet-950/15",
      )}>
        <div className="p-4 flex items-start gap-4">
          {/* Logo */}
          <TickerLogo symbol={signal.symbol} size={44} />

          {/* Main info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-black text-xl leading-none">{signal.symbol}</span>
              <span className={cn(
                "font-mono text-[9px] font-bold px-2 py-0.5 rounded-md border tracking-widest",
                isBig
                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                  : "bg-violet-500/20 text-violet-300 border-violet-500/40",
              )}>
                {isBig ? "◆ BIG DIPPER" : "✦ LITTLE DIPPER"}
              </span>
              {/* Status pill */}
              {isActive ? (
                <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-md border tracking-widest bg-green-500/15 text-green-300 border-green-500/40 inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" /> ACTIVE
                </span>
              ) : (
                <span className={cn(
                  "font-mono text-[9px] font-bold px-2 py-0.5 rounded-md border tracking-widest",
                  isWon ? "bg-green-500/15 text-green-300 border-green-500/40"
                    : isLost ? "bg-red-500/15 text-red-300 border-red-500/40"
                    : "bg-muted/20 text-muted-foreground border-border/40",
                )}>
                  {isWon ? "WON" : isLost ? "STOPPED" : status.toUpperCase()}
                </span>
              )}
            </div>
            {/* Entry → Target */}
            <div className="flex items-center gap-2 mt-2 font-mono text-xs text-muted-foreground/70">
              <span>Entry <span className="text-foreground font-semibold">${signal.entryPrice?.toFixed(2)}</span></span>
              <span className="text-muted-foreground/30">→</span>
              <span>Target <span className="text-green-400 font-semibold">${signal.takeProfit?.toFixed(2)}</span></span>
              <span className="text-muted-foreground/30">·</span>
              <span>SL <span className="text-red-400/70 font-semibold">${signal.stopLoss?.toFixed(2)}</span></span>
            </div>
            {/* Progress bar (active only) */}
            {isActive && signal.progressPercent !== null && (
              <div className="mt-2 space-y-1">
                <div className="h-1.5 w-full rounded-full bg-muted/30 overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all", progress >= 80 ? "bg-green-400" : "bg-cyan-500")}
                    style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right column */}
          <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
            {pnl !== null && (
              <div className={cn(
                "font-mono font-bold text-sm",
                pnlPositive ? "text-green-400" : "text-red-400"
              )}>
                {pnlPositive ? "+" : ""}{pnl.toFixed(2)}%
              </div>
            )}
            <div className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground/50">
              <Clock className="w-3 h-3" />
              {entryDate(signal.entryTime)}
            </div>
            {isActive && signal.progressPercent !== null && (
              <div className="font-mono text-[10px] text-muted-foreground/50">
                {Math.round(signal.progressPercent)}% to target
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

// ─── Top Performer Card ───────────────────────────────────────────────────────

function PerformerCard({ ticker, rank }: { ticker: any; rank: number }) {
  const isActive  = ticker.signalStatus === "signal";
  const isWarning = ticker.signalStatus === "warning";
  const wr        = ticker.btTrades > 0 ? ticker.btWinRate : ticker.winRate;
  const tradeCount = ticker.btTrades > 0 ? ticker.btTrades : ticker.totalTrades;

  return (
    <Link href={`/tickers/${ticker.symbol}`}>
      <div className="rounded-xl border border-border/30 bg-card/40 hover:bg-card/70 hover:border-primary/30 transition-all cursor-pointer p-4 flex items-center gap-3">
        {/* Rank */}
        <span className="font-mono text-xs text-muted-foreground/40 w-4 text-center shrink-0">
          #{rank}
        </span>

        {/* Logo */}
        <TickerLogo symbol={ticker.symbol} size={38} />

        {/* Name + signal badge */}
        <div className="flex-1 min-w-0">
          <div className="font-mono font-bold text-base leading-tight">{ticker.symbol}</div>
          <div className="flex items-center gap-1.5 mt-0.5">
            {(isActive || isWarning) && (
              <div className={cn(
                "w-1.5 h-1.5 rounded-full shrink-0 animate-pulse",
                isActive ? "bg-green-400" : "bg-yellow-400"
              )} />
            )}
            <span className={cn(
              "font-mono text-[10px]",
              isActive ? "text-green-400" : isWarning ? "text-yellow-400" : "text-muted-foreground/40"
            )}>
              {isActive ? "ACTIVE SIGNAL" : isWarning ? "WATCH" : ticker.tierName ?? ""}
            </span>
          </div>
        </div>

        {/* Win rate hero + trade count */}
        <div className="text-right shrink-0">
          <div className="font-mono text-sm font-bold tabular-nums text-amber-400">
            {wr.toFixed(1)}%
          </div>
          <div className="font-mono text-[10px] text-muted-foreground/40 mt-0.5">
            {tradeCount} wins
          </div>
        </div>
      </div>
    </Link>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({
    query: { refetchInterval: 60000, queryKey: getGetDashboardSummaryQueryKey() }
  });
  const { data: recentSignals, isLoading: loadingRecent } = useListSignals(
    { limit: 5 },
    { query: { refetchInterval: 30000, queryKey: getListSignalsQueryKey({ limit: 5 }) } }
  );

  const topPerformers = summary?.topTickers
    .slice()
    .sort((a, b) => b.winRate - a.winRate)
    .slice(0, 6) ?? [];

  return (
    <div className="space-y-7 animate-in fade-in duration-500">

      {/* ── Page Header ─────────────────────────────────────────────── */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] text-muted-foreground/50 tracking-[0.3em] mb-1">BIG DIPPER TRADES</p>
          <h1 className="font-mono font-black text-3xl tracking-tighter leading-none">COMMAND CENTER</h1>
          <p className="font-mono text-xs text-muted-foreground/60 mt-1.5">
            Live signals · Sector radar · Performance tracking
          </p>
        </div>
        <Link href="/tickers">
          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-border/40 bg-card/40 px-3 py-2 hover:border-primary/40 transition-all cursor-pointer">
            <Activity className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="font-mono text-xs text-muted-foreground">VIEW WATCHLIST</span>
            <ArrowRight className="w-3 h-3 text-muted-foreground" />
          </div>
        </Link>
      </div>

      <TelegramSignalsBanner />
      <FreeTrialBanner />

      {/* ── Stat Cards ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          title="ACTIVE SIGNALS"
          value={summary?.activeSignals}
          sub="Live open trades"
          icon={Activity}
          loading={loadingSummary}
          accent="cyan"
        />
        <StatCard
          title="TODAY'S SIGNALS"
          value={summary?.hotSetups}
          sub="Fired today (ET)"
          icon={Zap}
          loading={loadingSummary}
          accent="amber"
        />
        <StatCard
          title="TOTAL TRADES"
          value={summary?.totalTrades}
          sub="Completed signals"
          icon={Target}
          loading={loadingSummary}
        />
        <StatCard
          title="PERFORMANCE"
          value="STATS →"
          sub="Win rates · Charts"
          icon={BarChart2}
          loading={false}
          accent="green"
          href="/stats"
        />
      </div>

      {/* ── Sector Radar ────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-primary/15 bg-card/60 p-5">
        <SectorHeatmap />
      </div>

      {/* ── Signals + Performers ────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Recent Signals — 2/3 width */}
        <div className="col-span-1 lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span className="font-mono font-bold text-base tracking-wide">RECENT SIGNALS</span>
            </div>
            <Link href="/signals">
              <span className="font-mono text-[10px] text-primary/70 hover:text-primary flex items-center gap-1 transition-colors">
                VIEW ALL <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
          </div>

          {loadingRecent ? (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-xl" />)}
            </div>
          ) : !recentSignals?.length ? (
            <div className="rounded-xl border border-dashed border-border/40 bg-card/30 flex flex-col items-center justify-center h-36 text-muted-foreground font-mono gap-2">
              <Target className="w-7 h-7 opacity-30" />
              <span className="text-sm">NO SIGNALS YET</span>
              <span className="text-[10px] text-muted-foreground/50">The scanner checks every 30 min during market hours</span>
            </div>
          ) : (
            <div className="space-y-3">
              {recentSignals.map(signal => (
                <SignalCard key={signal.id} signal={signal} />
              ))}
            </div>
          )}
        </div>

        {/* Top Performers — 1/3 width */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span className="font-mono font-bold text-base tracking-wide">TOP PERFORMERS</span>
            </div>
            <Link href="/tickers">
              <span className="font-mono text-[10px] text-primary/70 hover:text-primary flex items-center gap-1 transition-colors">
                ALL <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
          </div>

          {/* BT disclaimer */}
          <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/15 bg-amber-500/5 px-3 py-2">
            <Star className="w-3 h-3 text-amber-400/60 mt-0.5 shrink-0" />
            <p className="font-mono text-[10px] text-muted-foreground/60 leading-relaxed">
              Win rates sourced from 24-month backtest data. <span className="text-amber-400/70 font-bold">BT</span> = backtest result, not live trading history.
            </p>
          </div>

          {loadingSummary ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[72px] w-full rounded-xl" />)}
            </div>
          ) : (
            <div className="space-y-2">
              {topPerformers.map((ticker, idx) => (
                <PerformerCard key={ticker.symbol} ticker={ticker} rank={idx + 1} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
