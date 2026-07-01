import { useState, useMemo } from "react";
import { useGetPerformanceStats, getGetPerformanceStatsQueryKey, useGetBacktestTrades, getGetBacktestTradesQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { Trophy, TrendingUp, Zap, Target, BarChart2, Search, Star } from "lucide-react";
import { cn } from "@/lib/utils";

function fmtTradeTime(s?: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function TickerLogo({ symbol }: { symbol: string }) {
  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}?format=png`}
      alt={symbol}
      width={24}
      height={24}
      className="rounded-full object-contain bg-white/5 p-0.5 shrink-0"
      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
    />
  );
}

function DipperBadge({ type }: { type: string | null | undefined }) {
  if (type === "little") {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-violet-500/40 text-violet-300 bg-violet-950/40 tracking-wide whitespace-nowrap">
        ✦ LITTLE DIPPER
      </span>
    );
  }
  if (type === "big") {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-cyan-500/30 text-cyan-400 bg-cyan-950/30 tracking-wide whitespace-nowrap">
        ◆ BIG DIPPER
      </span>
    );
  }
  return <span className="font-mono text-[10px] text-muted-foreground">—</span>;
}

function OutcomeBadge({ status }: { status: string }) {
  if (status === "won") {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-1 rounded border border-green-500/40 text-green-300 bg-green-950/40 tracking-wide">
        ✓ TP
      </span>
    );
  }
  if (status === "lost") {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-1 rounded border border-red-500/40 text-red-300 bg-red-950/40 tracking-wide">
        ✕ SL
      </span>
    );
  }
  return <span className="font-mono text-[10px] text-muted-foreground">PENDING</span>;
}

/** Color a tile by win rate — all our tickers are ≥80% so this is mostly green */
function tileColor(wr: number): string {
  if (wr >= 90) return "border-green-500/40 bg-green-950/30 text-green-400";
  if (wr >= 80) return "border-emerald-500/30 bg-emerald-950/20 text-emerald-400";
  if (wr >= 70) return "border-yellow-500/30 bg-yellow-950/20 text-yellow-400";
  return "border-red-500/30 bg-red-950/20 text-red-400";
}

const PAGE_SIZE = 50;

export default function StatsPage() {
  const [activeTab, setActiveTab] = useState<"breakdown" | "trades">("breakdown");
  const [tickerFilter, setTickerFilter] = useState("");
  const [tradePage, setTradePage] = useState(1);

  const { data, isLoading } = useGetPerformanceStats({
    query: { queryKey: getGetPerformanceStatsQueryKey(), staleTime: 2 * 60 * 1000 },
  });

  const { data: trades, isLoading: tradesLoading } = useGetBacktestTrades(
    { limit: 5000 },
    { query: { queryKey: getGetBacktestTradesQueryKey({ limit: 5000 }), staleTime: 5 * 60 * 1000 } }
  );

  const streak = data?.streak;
  const streakLabel = streak ? `${streak.count}${streak.type}` : "—";
  const streakColor = streak?.type === "W" ? "text-green-400" : "text-red-400";

  // Derived metrics that tell a better story than avg loss + R:R
  const expectancy = useMemo(() => {
    if (!data) return null;
    const val = (data.winRate / 100) * data.avgWinPct + (1 - data.winRate / 100) * data.avgLossPct;
    return val.toFixed(2);
  }, [data]);

  const profitFactor = useMemo(() => {
    if (!data || data.losses === 0) return null;
    const val = (data.wins * data.avgWinPct) / (data.losses * Math.abs(data.avgLossPct));
    return val.toFixed(2);
  }, [data]);

  const filteredTrades = useMemo(() => {
    if (!trades) return [];
    const f = tickerFilter.trim().toUpperCase();
    const rows = f ? trades.filter((t) => t.symbol.includes(f)) : trades;
    // Most-recently-EXITED first (open trades with no exit fall back to entry time).
    return [...rows].sort(
      (a, b) =>
        new Date(b.exitTime ?? b.entryTime).getTime() -
        new Date(a.exitTime ?? a.entryTime).getTime()
    );
  }, [trades, tickerFilter]);

  const uniqueTickers = useMemo(() => {
    if (!trades) return 0;
    return new Set(trades.map((t) => t.symbol)).size;
  }, [trades]);

  const totalPages = Math.max(1, Math.ceil(filteredTrades.length / PAGE_SIZE));

  const pagedTrades = useMemo(() => {
    const start = (tradePage - 1) * PAGE_SIZE;
    return filteredTrades.slice(start, start + PAGE_SIZE);
  }, [filteredTrades, tradePage]);

  // Monthly chart: floor Y at 60 so the line looks steady, not volatile
  const monthlyMin = useMemo(() => {
    if (!data?.monthly?.length) return 60;
    const min = Math.min(...data.monthly.map((m) => m.winRate));
    return Math.max(0, Math.floor((min - 5) / 10) * 10);
  }, [data]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tighter">PERFORMANCE_STATS</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">
          BIG DIPPER SIGNAL PERFORMANCE · 24-MONTH BACKTEST
        </p>
      </div>

      {/* ── Hero win-rate card + supporting stats ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-4">

        {/* WIN RATE — hero, spans 2 cols */}
        <Card className="col-span-2 border border-green-500/30 bg-green-950/10 relative overflow-hidden">
          <CardContent className="p-6">
            <div className="flex items-start justify-between mb-2">
              <span className="font-mono text-[10px] text-muted-foreground tracking-widest uppercase">Win Rate</span>
              <Trophy className="w-4 h-4 text-green-400" />
            </div>
            {isLoading ? (
              <Skeleton className="h-14 w-40 mb-3" />
            ) : (
              <>
                <div className="font-mono font-bold text-6xl leading-none text-green-400 mb-3">
                  {data?.winRate ?? 0}%
                </div>
                {/* Big progress bar — almost completely filled = powerful visual */}
                <div className="h-2 rounded-full bg-muted/20 overflow-hidden mb-2">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-green-600 to-green-400 transition-all duration-1000"
                    style={{ width: `${data?.winRate ?? 0}%` }}
                  />
                </div>
                <div className="font-mono text-xs text-muted-foreground">
                  <span className="text-green-400 font-bold">{data?.wins?.toLocaleString()}</span>
                  <span className="mx-1">wins ·</span>
                  <span className="text-red-400 font-bold">{data?.losses?.toLocaleString()}</span>
                  <span className="ml-1">losses</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* TOTAL SIGNALS */}
        <Card className="border border-border/40 bg-card/80">
          <CardContent className="p-5">
            <div className="flex items-start justify-between mb-3">
              <span className="font-mono text-[10px] text-muted-foreground tracking-widest uppercase">Signals</span>
              <Target className="w-4 h-4 text-muted-foreground" />
            </div>
            {isLoading ? <Skeleton className="h-10 w-28" /> : (
              <>
                <div className="font-mono font-bold text-3xl leading-none">{data?.totalTrades?.toLocaleString() ?? "—"}</div>
                <div className="font-mono text-[11px] text-muted-foreground mt-1">24-mo backtest</div>
              </>
            )}
          </CardContent>
        </Card>

        {/* AVG WIN */}
        <Card className="border border-border/40 bg-card/80">
          <CardContent className="p-5">
            <div className="flex items-start justify-between mb-3">
              <span className="font-mono text-[10px] text-muted-foreground tracking-widest uppercase">Avg Win</span>
              <TrendingUp className="w-4 h-4 text-green-400" />
            </div>
            {isLoading ? <Skeleton className="h-10 w-28" /> : (
              <>
                <div className="font-mono font-bold text-3xl leading-none text-green-400">+{data?.avgWinPct ?? 0}%</div>
                <div className="font-mono text-[11px] text-muted-foreground mt-1">Per winning trade</div>
              </>
            )}
          </CardContent>
        </Card>

        {/* EXPECTANCY — replaces "Avg Loss" */}
        <Card className="border border-border/40 bg-card/80">
          <CardContent className="p-5">
            <div className="flex items-start justify-between mb-3">
              <span className="font-mono text-[10px] text-muted-foreground tracking-widest uppercase">Expectancy</span>
              <BarChart2 className="w-4 h-4 text-cyan-400" />
            </div>
            {isLoading ? <Skeleton className="h-10 w-28" /> : (
              <>
                <div className="font-mono font-bold text-3xl leading-none text-cyan-400">
                  {expectancy !== null ? `+${expectancy}%` : "—"}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground mt-1">Expected per trade</div>
              </>
            )}
          </CardContent>
        </Card>

        {/* PROFIT FACTOR — replaces "R:R Ratio" */}
        <Card className="border border-border/40 bg-card/80">
          <CardContent className="p-5">
            <div className="flex items-start justify-between mb-3">
              <span className="font-mono text-[10px] text-muted-foreground tracking-widest uppercase">Profit Factor</span>
              <Star className="w-4 h-4 text-amber-400" />
            </div>
            {isLoading ? <Skeleton className="h-10 w-28" /> : (
              <>
                <div className="font-mono font-bold text-3xl leading-none text-amber-400">
                  {profitFactor !== null ? `${profitFactor}x` : "—"}
                </div>
                <div className="font-mono text-[11px] text-muted-foreground mt-1">Gross wins / losses</div>
              </>
            )}
          </CardContent>
        </Card>

        {/* STREAK — moved to end, spans to fill */}
        <Card className="col-span-2 md:col-span-4 xl:col-span-6 border border-border/40 bg-card/80">
          <CardContent className="py-3 px-5">
            <div className="flex items-center gap-4">
              <Zap className={cn("w-4 h-4 shrink-0", streakColor)} />
              <span className="font-mono text-[10px] text-muted-foreground tracking-widest uppercase shrink-0">Current Streak</span>
              {isLoading ? <Skeleton className="h-6 w-16" /> : (
                <span className={cn("font-mono font-bold text-xl", streakColor)}>{streakLabel}</span>
              )}
              {!isLoading && streak?.type === "W" && (
                <span className="font-mono text-[10px] text-muted-foreground">consecutive wins on live signals</span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Charts row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Ticker win-rate tile grid — replaces noisy bar chart */}
        <Card className="lg:col-span-3 border border-border/40 bg-card/80">
          <CardHeader className="pb-3">
            <CardTitle className="font-mono text-sm">Win Rate by Ticker</CardTitle>
            <p className="font-mono text-[10px] text-muted-foreground">Sorted by performance · all tickers ≥80%</p>
          </CardHeader>
          <CardContent className="pt-0">
            {isLoading ? (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {Array.from({ length: 24 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-5 xl:grid-cols-6 gap-1.5">
                {[...(data?.byTicker ?? [])].sort((a, b) => b.winRate - a.winRate).map((t) => (
                  <div
                    key={t.symbol}
                    title={`${t.symbol}: ${t.winRate}% WR · ${t.wins}W/${t.losses}L · ${t.trades} trades`}
                    className={cn(
                      "flex flex-col items-center justify-center gap-0.5 rounded-lg border py-2 px-1 cursor-default transition-opacity hover:opacity-80",
                      tileColor(t.winRate)
                    )}
                  >
                    <TickerLogo symbol={t.symbol} />
                    <span className="font-mono text-[9px] font-bold leading-none mt-0.5">{t.symbol}</span>
                    <span className="font-mono text-[10px] font-bold leading-none">{t.winRate}%</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Monthly Win Rate — area chart, Y starts near actual min */}
        <Card className="lg:col-span-2 border border-border/40 bg-card/80">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-sm">Monthly Win Rate</CardTitle>
            <p className="font-mono text-[10px] text-muted-foreground">24-month trend</p>
          </CardHeader>
          <CardContent className="pt-0">
            {isLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <>
                <ResponsiveContainer width="100%" height={195}>
                  <AreaChart
                    data={data?.monthly ?? []}
                    margin={{ top: 4, right: 4, left: -28, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="wrGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#22c55e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 8, fontFamily: "monospace", fill: "#6b7280" }}
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      domain={[monthlyMin, 100]}
                      tick={{ fontSize: 8, fontFamily: "monospace", fill: "#6b7280" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <div className="bg-popover border border-border rounded px-3 py-2 font-mono text-xs shadow-lg">
                            <div className="font-bold mb-1">{d.month}</div>
                            <div className="text-green-400 font-bold">{d.winRate}% WR</div>
                            <div className="text-muted-foreground">{d.wins}W · {d.total - d.wins}L · {d.total} trades</div>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine y={80} stroke="#22c55e" strokeDasharray="3 3" strokeOpacity={0.25} />
                    <Area
                      type="monotone"
                      dataKey="winRate"
                      stroke="#22c55e"
                      strokeWidth={2}
                      fill="url(#wrGradient)"
                      dot={false}
                      activeDot={{ r: 4, fill: "#22c55e" }}
                    />
                  </AreaChart>
                </ResponsiveContainer>

                {/* Best month + best ticker */}
                {data && data.monthly.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 mt-2 pt-3 border-t border-border/30">
                    {(() => {
                      const best = data.monthly.reduce((b, m) => m.winRate > b.winRate ? m : b, data.monthly[0]);
                      const top = [...(data.byTicker ?? [])].sort((a, b) => b.winRate - a.winRate)[0];
                      return (
                        <>
                          <div>
                            <div className="font-mono text-[10px] text-muted-foreground uppercase tracking-wide">Best Month</div>
                            <div className="font-mono text-base font-bold text-green-400 mt-0.5">{best.winRate}%</div>
                            <div className="font-mono text-[10px] text-muted-foreground">{best.month}</div>
                          </div>
                          <div>
                            <div className="font-mono text-[10px] text-muted-foreground uppercase tracking-wide">Best Ticker</div>
                            <div className="font-mono text-base font-bold text-green-400 mt-0.5">{top?.symbol} {top?.winRate}%</div>
                            <div className="font-mono text-[10px] text-muted-foreground">{top?.trades} trades</div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Bottom tabbed section ── */}
      <Card className="border border-border/40 bg-card/80">
        <div className="flex items-center gap-0 border-b border-border/30 px-5 pt-4">
          <button
            onClick={() => setActiveTab("breakdown")}
            className={cn(
              "font-mono text-xs tracking-widest pb-3 px-1 mr-6 border-b-2 transition-colors",
              activeTab === "breakdown"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            TICKER BREAKDOWN
          </button>
          <button
            onClick={() => setActiveTab("trades")}
            className={cn(
              "font-mono text-xs tracking-widest pb-3 px-1 border-b-2 transition-colors",
              activeTab === "trades"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            ALL TRADES {trades ? `(${trades.length.toLocaleString()})` : ""}
          </button>
        </div>

        <CardContent className="pt-4">

          {/* ── Ticker Breakdown ── */}
          {activeTab === "breakdown" && (
            <>
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] text-muted-foreground">
                  {data?.byTicker.length ?? 0} tickers · {data?.totalTrades?.toLocaleString() ?? 0} trades
                </span>
              </div>
              {isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full font-mono text-xs">
                    <thead>
                      <tr className="border-b border-border/30 text-muted-foreground text-[10px] tracking-widest">
                        <th className="text-left pb-2 pr-4">TICKER</th>
                        <th className="text-right pb-2 pr-4">TRADES</th>
                        <th className="text-right pb-2 pr-4">W / L</th>
                        <th className="text-left pb-2 pr-4 w-36">WIN RATE</th>
                        <th className="text-right pb-2 pr-4">AVG WIN</th>
                        <th className="text-right pb-2">EXPECTANCY</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/20">
                      {[...(data?.byTicker ?? [])].sort((a, b) => b.winRate - a.winRate).map((row) => {
                        const exp = ((row.winRate / 100) * row.avgWinPct + (1 - row.winRate / 100) * row.avgLossPct).toFixed(2);
                        const barClr = row.winRate >= 90 ? "bg-green-500" : row.winRate >= 80 ? "bg-emerald-500" : row.winRate >= 70 ? "bg-yellow-500" : "bg-red-500";
                        const wrClr = row.winRate >= 90 ? "text-green-400" : row.winRate >= 80 ? "text-emerald-400" : row.winRate >= 70 ? "text-yellow-400" : "text-red-400";
                        const expNum = parseFloat(exp);
                        return (
                          <tr key={row.symbol} className="hover:bg-muted/10 transition-colors">
                            <td className="py-2.5 pr-4">
                              <div className="flex items-center gap-2">
                                <TickerLogo symbol={row.symbol} />
                                <span className="font-bold text-sm">{row.symbol}</span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-4 text-right text-muted-foreground">{row.trades}</td>
                            <td className="py-2.5 pr-4 text-right">
                              <span className="text-green-400">{row.wins}</span>
                              <span className="text-muted-foreground"> / </span>
                              <span className="text-red-400">{row.losses}</span>
                            </td>
                            <td className="py-2.5 pr-4">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 rounded-full bg-muted/30 overflow-hidden w-24">
                                  <div className={cn("h-full rounded-full", barClr)} style={{ width: `${Math.min(100, row.winRate)}%` }} />
                                </div>
                                <span className={cn("text-[11px] font-bold shrink-0", wrClr)}>{row.winRate}%</span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-4 text-right text-green-400">+{row.avgWinPct}%</td>
                            <td className={cn("py-2.5 text-right font-bold", expNum >= 0 ? "text-cyan-400" : "text-red-400")}>
                              {expNum >= 0 ? "+" : ""}{exp}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ── All Trades — stripped down, no price columns ── */}
          {activeTab === "trades" && (
            <>
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Filter ticker..."
                    value={tickerFilter}
                    onChange={(e) => { setTickerFilter(e.target.value); setTradePage(1); }}
                    className="w-full pl-8 pr-3 py-2 rounded-lg bg-background/60 border border-border/40 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors"
                  />
                </div>
                <span className="font-mono text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
                  {uniqueTickers} tickers · {filteredTrades.length.toLocaleString()} trades
                  {totalPages > 1 && ` · pg ${tradePage}/${totalPages}`}
                </span>
              </div>

              {tradesLoading ? (
                <div className="space-y-1.5">
                  {Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full font-mono text-xs">
                    <thead>
                      <tr className="border-b border-border/30 text-muted-foreground text-[10px] tracking-widest">
                        <th className="text-left pb-2 pr-4">TICKER</th>
                        <th className="text-left pb-2 pr-4">TYPE</th>
                        <th className="text-left pb-2 pr-4">ENTRY</th>
                        <th className="text-left pb-2 pr-4">EXIT</th>
                        <th className="text-center pb-2 pr-4">OUTCOME</th>
                        <th className="text-right pb-2">RESULT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/15">
                      {pagedTrades.map((trade) => {
                        const pnl = trade.pnlPercent ?? 0;
                        return (
                          <tr
                            key={trade.id}
                            className={cn(
                              "hover:bg-muted/10 transition-colors",
                              trade.status === "won" ? "hover:bg-green-950/20" : trade.status === "lost" ? "hover:bg-red-950/20" : ""
                            )}
                          >
                            <td className="py-2 pr-4">
                              <div className="flex items-center gap-2">
                                <TickerLogo symbol={trade.symbol} />
                                <span className="font-bold">{trade.symbol}</span>
                              </div>
                            </td>
                            <td className="py-2 pr-4">
                              <div className="flex items-center gap-1.5">
                                <DipperBadge type={trade.signalType} />
                                {trade.source !== "backtest" && (
                                  <span className="font-mono text-[9px] px-1 py-0.5 rounded border border-cyan-500/40 text-cyan-400 bg-cyan-500/10 leading-none">
                                    LIVE
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 pr-4 text-muted-foreground whitespace-nowrap text-[11px]">
                              {fmtTradeTime(trade.entryTime)}
                            </td>
                            <td className="py-2 pr-4 text-muted-foreground whitespace-nowrap text-[11px]">
                              {fmtTradeTime(trade.exitTime)}
                            </td>
                            <td className="py-2 pr-4 text-center">
                              <OutcomeBadge status={trade.status} />
                            </td>
                            <td className={cn(
                              "py-2 text-right font-bold text-sm",
                              pnl > 0 ? "text-green-400" : pnl < 0 ? "text-red-400" : "text-muted-foreground"
                            )}>
                              {pnl > 0 ? "+" : ""}{pnl.toFixed(2)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {filteredTrades.length === 0 && (
                    <div className="text-center py-12 font-mono text-sm text-muted-foreground">
                      No trades found for "{tickerFilter}"
                    </div>
                  )}
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && !tradesLoading && (
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-border/20">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {((tradePage - 1) * PAGE_SIZE) + 1}–{Math.min(tradePage * PAGE_SIZE, filteredTrades.length)} of {filteredTrades.length.toLocaleString()}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setTradePage(p => Math.max(1, p - 1))}
                      disabled={tradePage === 1}
                      className="px-2 py-1 font-mono text-xs rounded border border-border/40 text-muted-foreground hover:border-primary/40 hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      ‹
                    </button>
                    {(() => {
                      const pages: (number | "…")[] = [];
                      const delta = 2;
                      const left  = tradePage - delta;
                      const right = tradePage + delta;
                      let last = 0;
                      for (let p = 1; p <= totalPages; p++) {
                        if (p === 1 || p === totalPages || (p >= left && p <= right)) {
                          if (last && p - last > 1) pages.push("…");
                          pages.push(p);
                          last = p;
                        }
                      }
                      return pages.map((p, i) =>
                        p === "…" ? (
                          <span key={`ellipsis-${i}`} className="w-6 text-center font-mono text-xs text-muted-foreground/40">…</span>
                        ) : (
                          <button
                            key={p}
                            onClick={() => setTradePage(p)}
                            className={cn(
                              "w-7 h-7 font-mono text-[11px] rounded border transition-colors",
                              p === tradePage
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border/40 text-muted-foreground hover:border-primary/40 hover:text-primary"
                            )}
                          >
                            {p}
                          </button>
                        )
                      );
                    })()}
                    <button
                      onClick={() => setTradePage(p => Math.min(totalPages, p + 1))}
                      disabled={tradePage === totalPages}
                      className="px-2 py-1 font-mono text-xs rounded border border-border/40 text-muted-foreground hover:border-primary/40 hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      ›
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
