import { useGetDashboardSummary, useGetHotSignals, getGetDashboardSummaryQueryKey, getGetHotSignalsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatWinRate } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { StatusIndicator } from "@/components/status-indicator";
import { Activity, Target, Zap, Trophy, ArrowRight } from "lucide-react";
import { Link } from "wouter";

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({
    query: { refetchInterval: 60000, queryKey: getGetDashboardSummaryQueryKey() }
  });
  const { data: hotSignals, isLoading: loadingHot } = useGetHotSignals({
    query: { refetchInterval: 30000, queryKey: getGetHotSignalsQueryKey() }
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-mono font-bold tracking-tighter">COMMAND_CENTER</h1>
          <p className="text-muted-foreground font-mono text-sm mt-1">SYSTEM OVERVIEW & ACTIVE TARGETS</p>
        </div>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard title="WIN_RATE" value={summary ? formatWinRate(summary.overallWinRate) : null} icon={Trophy} loading={loadingSummary} />
        <StatCard title="ACTIVE_SIGNALS" value={summary?.activeSignals} icon={Activity} loading={loadingSummary} />
        <StatCard title="HOT_SETUPS" value={summary?.hotSetups} icon={Zap} loading={loadingSummary} className="border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.1)]" />
        <StatCard title="TOTAL_TRADES" value={summary?.totalTrades} icon={Target} loading={loadingSummary} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Hot Setups */}
        <div className="col-span-1 lg:col-span-2 space-y-4">
          <h2 className="text-xl font-mono font-bold flex items-center gap-2">
            <Zap className="w-5 h-5 text-amber-500" />
            HOT_SETUPS
          </h2>
          <div className="grid gap-3">
            {loadingHot ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
            ) : hotSignals?.length === 0 ? (
              <Card className="bg-card/50 border-dashed">
                <CardContent className="flex flex-col items-center justify-center h-32 text-muted-foreground font-mono">
                  <Target className="w-8 h-8 mb-2 opacity-50" />
                  NO HOT SETUPS FOUND
                </CardContent>
              </Card>
            ) : (
              hotSignals?.map(signal => (
                <Link key={signal.id} href={`/tickers/${signal.symbol}`}>
                  <Card className="hover:bg-accent/50 cursor-pointer transition-colors border-l-4 border-l-amber-500">
                    <CardContent className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="font-mono text-2xl font-bold">{signal.symbol}</div>
                        <TierBadge tier={signal.tier} tierName={signal.tierName} />
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-xs text-muted-foreground">ENTRY</div>
                        <div className="font-bold">${signal.entryPrice.toFixed(2)}</div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Top Tickers */}
        <div className="space-y-4">
          <h2 className="text-xl font-mono font-bold flex items-center justify-between">
            <span>TOP_MOVERS</span>
            <Link href="/tickers" className="text-xs text-primary hover:underline flex items-center">
              VIEW_ALL <ArrowRight className="w-3 h-3 ml-1" />
            </Link>
          </h2>
          <div className="space-y-3">
            {loadingSummary ? (
              Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
            ) : (
              summary?.topTickers.slice(0, 5).map(ticker => (
                <Link key={ticker.symbol} href={`/tickers/${ticker.symbol}`}>
                  <Card className="hover:bg-accent/50 cursor-pointer transition-colors">
                    <CardContent className="p-3 flex justify-between items-center">
                      <div>
                        <div className="font-mono font-bold">{ticker.symbol}</div>
                        <StatusIndicator status={ticker.signalStatus} className="mt-1" />
                      </div>
                      <div className="text-right">
                        <div className={ticker.changePercent >= 0 ? "text-green-500 font-mono" : "text-destructive font-mono"}>
                          {formatPercent(ticker.changePercent)}
                        </div>
                        <div className="text-xs font-mono text-muted-foreground mt-1">
                          WR: {formatWinRate(ticker.winRate)}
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

function StatCard({ title, value, icon: Icon, loading, className }: any) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-mono text-muted-foreground font-medium uppercase">{title}</CardTitle>
        <Icon className="w-4 h-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-20" />
        ) : (
          <div className="text-3xl font-mono font-bold">{value ?? "—"}</div>
        )}
      </CardContent>
    </Card>
  );
}
