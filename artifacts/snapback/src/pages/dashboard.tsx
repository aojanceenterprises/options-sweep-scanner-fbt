import { useState } from "react";
import {
  useGetDashboardSummary,
  useGetHotSignals,
  useGetMarketRegime,
  getGetDashboardSummaryQueryKey,
  getGetHotSignalsQueryKey,
  getGetMarketRegimeQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatWinRate } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { StatusIndicator } from "@/components/status-indicator";
import { Activity, Target, Zap, Trophy, ArrowRight, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";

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

function RegimeIcon({ regime }: { regime: string }) {
  if (regime === "prime")     return <TrendingUp className="w-8 h-8 text-green-400" />;
  if (regime === "extended")  return <TrendingUp className="w-8 h-8 text-cyan-400" />;
  if (regime === "deep")      return <TrendingDown className="w-8 h-8 text-orange-400" />;
  if (regime === "downtrend") return <TrendingDown className="w-8 h-8 text-red-400" />;
  return <Minus className="w-8 h-8 text-yellow-400" />;
}

function regimeLabel(regime: string) {
  if (regime === "prime")     return { label: "PRIME ZONE 🔥",  color: "text-green-400",  border: "border-green-500/40",  bg: "bg-green-950/25" };
  if (regime === "extended")  return { label: "EXTENDED",       color: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-950/20" };
  if (regime === "deep")      return { label: "DEEP PULLBACK",  color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-950/20" };
  if (regime === "downtrend") return { label: "DOWNTREND",      color: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-950/20" };
  return { label: "ANALYZING...", color: "text-muted-foreground", border: "border-border", bg: "bg-card" };
}

function snapbackLabel(score: number) {
  if (score >= 65) return { text: "PRIME CONDITIONS", color: "text-green-400" };
  if (score >= 35) return { text: "BUILDING SETUP", color: "text-yellow-400" };
  return { text: "WAITING FOR DIP", color: "text-red-400" };
}

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({
    query: { refetchInterval: 60000, queryKey: getGetDashboardSummaryQueryKey() }
  });
  const { data: hotSignals, isLoading: loadingHot } = useGetHotSignals({
    query: { refetchInterval: 30000, queryKey: getGetHotSignalsQueryKey() }
  });
  const { data: regime, isLoading: loadingRegime } = useGetMarketRegime({
    query: { refetchInterval: 120000, queryKey: getGetMarketRegimeQueryKey() }
  });

  const regimeStyle = regime ? regimeLabel(regime.regime) : regimeLabel("unknown");
  const snapback = regime ? snapbackLabel(regime.snapbackScore) : { text: "—", color: "text-muted-foreground" };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tighter">COMMAND_CENTER</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">SYSTEM OVERVIEW & ACTIVE TARGETS</p>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard title="WIN_RATE" value={summary ? formatWinRate(summary.overallWinRate) : null} icon={Trophy} loading={loadingSummary} />
        <StatCard title="ACTIVE_SIGNALS" value={summary?.activeSignals} icon={Activity} loading={loadingSummary} />
        <StatCard title="TODAY'S_SIGNALS" value={summary?.hotSetups} icon={Zap} loading={loadingSummary} className="border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.1)]" />
        <StatCard title="TOTAL_TRADES" value={summary?.totalTrades} icon={Target} loading={loadingSummary} />
      </div>

      {/* Market Regime Banner */}
      <Card className={cn("border", regimeStyle.border, regimeStyle.bg)}>
        <CardContent className="p-5">
          <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
            <div className="flex items-center gap-4">
              {loadingRegime ? (
                <Skeleton className="w-8 h-8 rounded-full" />
              ) : (
                <RegimeIcon regime={regime?.regime ?? "unknown"} />
              )}
              <div>
                <div className="text-xs font-mono text-muted-foreground tracking-widest mb-0.5">MARKET REGIME · SPY</div>
                {loadingRegime ? (
                  <Skeleton className="h-7 w-36" />
                ) : (
                  <div className={cn("text-2xl font-mono font-bold", regimeStyle.color)}>
                    {regimeStyle.label}
                  </div>
                )}
              </div>
            </div>

            <div className="h-px md:h-10 md:w-px bg-border" />

            <div>
              <div className="text-xs font-mono text-muted-foreground tracking-widest mb-0.5">BDT SCORE</div>
              {loadingRegime ? (
                <Skeleton className="h-6 w-40" />
              ) : (
                <>
                  <div className={cn("font-mono font-bold text-base", snapback.color)}>{snapback.text}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-32 h-2 bg-muted/40 rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full", regime && regime.snapbackScore >= 65 ? "bg-green-400" : regime && regime.snapbackScore >= 35 ? "bg-yellow-400" : "bg-red-400")}
                        style={{ width: `${regime?.snapbackScore ?? 0}%` }}
                      />
                    </div>
                    <span className="font-mono text-sm text-muted-foreground">{regime?.snapbackScore ?? 0}/100</span>
                  </div>
                </>
              )}
            </div>

            <div className="h-px md:h-10 md:w-px bg-border" />

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 flex-1">
              <div>
                <div className="text-[10px] font-mono text-muted-foreground">SPY DIP</div>
                <div className="font-mono font-bold text-lg">{loadingRegime ? "—" : regime?.spyRsi.toFixed(1)}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-muted-foreground">7D CHANGE</div>
                <div className={cn("font-mono font-bold text-lg", regime && regime.spyChangePercent >= 0 ? "text-green-400" : "text-red-400")}>
                  {loadingRegime ? "—" : `${regime && regime.spyChangePercent >= 0 ? "+" : ""}${regime?.spyChangePercent.toFixed(2)}%`}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-muted-foreground">FROM HIGH</div>
                <div className="font-mono font-bold text-lg">{loadingRegime ? "—" : `-${regime?.pullbackPct.toFixed(1)}%`}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-muted-foreground">SPY PRICE</div>
                <div className="font-mono font-bold text-lg">{loadingRegime ? "—" : `$${regime?.currentPrice.toFixed(2)}`}</div>
              </div>
            </div>
          </div>

          {regime?.description && (
            <div className="mt-4 pt-4 border-t border-border/50">
              <p className="font-mono text-sm text-muted-foreground">{regime.description}</p>
            </div>
          )}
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
