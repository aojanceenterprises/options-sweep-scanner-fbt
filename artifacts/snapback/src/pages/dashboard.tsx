import { useState } from "react";
import {
  useGetDashboardSummary,
  useGetHotSignals,
  getGetDashboardSummaryQueryKey,
  getGetHotSignalsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatWinRate } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { StatusIndicator } from "@/components/status-indicator";
import { SectorHeatmap } from "@/components/sector-heatmap";
import { Activity, Target, Zap, Trophy, ArrowRight, BarChart2 } from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useTrialDaysLeft } from "@/lib/auth";

const TRIAL_UPGRADE_URL =
  "http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-upgrade-page-current-in-30-day-trial&utm_medium=sup";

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
          <p className="text-xs text-slate-400">Upgrade now to unlock all 45+ tickers, Little Dipper VIP signals &amp; more</p>
        </div>
      </div>
      <span className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-bold text-[#0a0f1e] shadow shadow-cyan-500/20 transition group-hover:bg-cyan-400">
        UPGRADE <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </a>
  );
}

function TickerLogo({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const [error, setError] = useState(false);
  if (error) {
    return (
      <div
        className="rounded-full bg-primary/20 flex items-center justify-center font-mono font-bold text-primary shrink-0"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.28) }}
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

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({
    query: { refetchInterval: 60000, queryKey: getGetDashboardSummaryQueryKey() }
  });
  const { data: hotSignals, isLoading: loadingHot } = useGetHotSignals({
    query: { refetchInterval: 30000, queryKey: getGetHotSignalsQueryKey() }
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tighter">COMMAND_CENTER</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">SYSTEM OVERVIEW & ACTIVE TARGETS</p>
      </div>

      <FreeTrialBanner />

      {/* Top Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard title="ACTIVE_SIGNALS" value={summary?.activeSignals} icon={Activity} loading={loadingSummary} />
        <StatCard title="TODAY'S_SIGNALS" value={summary?.hotSetups} icon={Zap} loading={loadingSummary} className="border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.1)]" />
        <StatCard title="TOTAL_TRADES" value={summary?.totalTrades} icon={Target} loading={loadingSummary} />
        {/* Stats CTA instead of raw win rate */}
        <Link href="/stats">
          <Card className="h-full cursor-pointer group hover:border-green-500/50 hover:shadow-[0_0_15px_rgba(34,197,94,0.1)] transition-all border-green-500/20">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">PERFORMANCE</CardTitle>
              <BarChart2 className="w-5 h-5 text-muted-foreground group-hover:text-green-400 transition-colors" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-mono font-bold text-green-400">VIEW STATS</div>
              <div className="text-[10px] font-mono text-muted-foreground mt-0.5">Win rates · Charts →</div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Sector Radar */}
      <Card className="border border-primary/20 bg-card/80">
        <CardContent className="p-5">
          <SectorHeatmap />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Hot Setups */}
        <div className="col-span-1 lg:col-span-2 space-y-4">
          <h2 className="text-xl font-mono font-bold flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" />
            TODAY'S_SIGNALS
          </h2>
          <div className="grid gap-3">
            {loadingHot ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
            ) : hotSignals?.length === 0 ? (
              <Card className="bg-card/50 border-dashed">
                <CardContent className="flex flex-col items-center justify-center h-32 text-muted-foreground font-mono">
                  <Target className="w-8 h-8 mb-2 opacity-50" />
                  NO SIGNALS FIRED TODAY
                </CardContent>
              </Card>
            ) : (
              hotSignals?.map(signal => (
                <Link key={signal.id} href={`/tickers/${signal.symbol}`}>
                  <Card className="hover:bg-accent/50 cursor-pointer transition-colors border-l-4 border-l-amber-500">
                    <CardContent className="p-5 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <TickerLogo symbol={signal.symbol} size={40} />
                        <div>
                          <div className="font-mono text-2xl font-bold">{signal.symbol}</div>
                          <TierBadge tier={signal.tier} tierName={signal.tierName} />
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-xs text-muted-foreground">ENTRY</div>
                        <div className="font-bold text-lg">${signal.entryPrice.toFixed(2)}</div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Top Performers */}
        <div className="space-y-4">
          <h2 className="text-xl font-mono font-bold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              TOP_PERFORMERS
            </span>
            <Link href="/tickers" className="text-xs text-primary hover:underline flex items-center">
              VIEW_ALL <ArrowRight className="w-3 h-3 ml-1" />
            </Link>
          </h2>
          <div className="space-y-3">
            {loadingSummary ? (
              Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-18 w-full" />)
            ) : (
              summary?.topTickers
                .slice()
                .sort((a, b) => b.winRate - a.winRate)
                .slice(0, 6)
                .map((ticker, idx) => (
                  <Link key={ticker.symbol} href={`/tickers/${ticker.symbol}`}>
                    <Card className="hover:bg-accent/50 cursor-pointer transition-colors">
                      <CardContent className="p-4 flex items-center gap-3">
                        <div className="text-xs font-mono text-muted-foreground w-5 text-center shrink-0">
                          #{idx + 1}
                        </div>
                        <TickerLogo symbol={ticker.symbol} size={36} />
                        <div className="flex-1 min-w-0">
                          <div className="font-mono font-bold text-base">{ticker.symbol}</div>
                          <StatusIndicator status={ticker.signalStatus} className="mt-0.5" />
                        </div>
                        <div className="text-right shrink-0">
                          <div className={ticker.changePercent >= 0 ? "text-green-500 font-mono text-sm" : "text-destructive font-mono text-sm"}>
                            {formatPercent(ticker.changePercent)}
                          </div>
                          <div className="text-xs font-mono text-amber-400 font-bold mt-0.5">
                            {formatWinRate(ticker.winRate)} WR
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, loading, className }: {
  title: string;
  value: string | number | null | undefined;
  icon: React.ElementType;
  loading?: boolean;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{title}</CardTitle>
        <Icon className="w-5 h-5 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-10 w-24" />
        ) : (
          <div className="text-4xl font-mono font-bold">{value ?? "—"}</div>
        )}
      </CardContent>
    </Card>
  );
}
