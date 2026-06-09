import { useGetPerformanceStats, getGetPerformanceStatsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, ReferenceLine, Cell } from "recharts";
import { Trophy, TrendingUp, TrendingDown, Zap, Target, BarChart2 } from "lucide-react";
import { cn } from "@/lib/utils";

function TickerLogo({ symbol }: { symbol: string }) {
  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}?format=png`}
      alt={symbol}
      width={28}
      height={28}
      className="rounded-full object-contain bg-white/5 p-0.5 shrink-0"
      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
    />
  );
}

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  color,
  loading,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  color?: string;
  loading?: boolean;
}) {
  return (
    <Card className="border border-border/40 bg-card/80">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <span className="font-mono text-[10px] text-muted-foreground tracking-widest uppercase">{label}</span>
          <Icon className={cn("w-4 h-4 text-muted-foreground", color)} />
        </div>
        {loading ? (
          <Skeleton className="h-10 w-28" />
        ) : (
          <>
            <div className={cn("font-mono font-bold text-3xl leading-none", color ?? "text-foreground")}>
              {value}
            </div>
            {sub && <div className="font-mono text-[11px] text-muted-foreground mt-1">{sub}</div>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

const barColor = (wr: number) =>
  wr >= 75 ? "#22c55e" : wr >= 50 ? "#3b82f6" : "#ef4444";

export default function StatsPage() {
  const { data, isLoading } = useGetPerformanceStats({
    query: { queryKey: getGetPerformanceStatsQueryKey(), staleTime: 2 * 60 * 1000 },
  });

  const streak = data?.streak;
  const streakLabel = streak ? `${streak.count}${streak.type}` : "—";
  const streakColor = streak?.type === "W" ? "text-green-400" : "text-red-400";

  const topTickers = data?.byTicker.slice(0, 5) ?? [];

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tighter">PERFORMANCE_STATS</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">
          BIG DIPPER SIGNAL PERFORMANCE · 24-MONTH BACKTEST
        </p>
      </div>

      {/* Summary stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          label="TOTAL SIGNALS"
          value={isLoading ? "—" : String(data?.totalTrades ?? 0)}
          sub={isLoading ? "" : `Since 24-mo backtest`}
          icon={Target}
          loading={isLoading}
        />
        <StatCard
          label="WIN RATE"
          value={isLoading ? "—" : `${data?.winRate ?? 0}%`}
          sub={isLoading ? "" : `${data?.wins}W / ${data?.losses}L`}
          icon={Trophy}
          color="text-green-400"
          loading={isLoading}
        />
        <StatCard
          label="AVG WIN"
          value={isLoading ? "—" : `+${data?.avgWinPct ?? 0}%`}
          sub="Per trade"
          icon={TrendingUp}
          color="text-green-400"
          loading={isLoading}
        />
        <StatCard
          label="AVG LOSS"
          value={isLoading ? "—" : `${data?.avgLossPct ?? 0}%`}
          sub="Per trade"
          icon={TrendingDown}
          color="text-red-400"
          loading={isLoading}
        />
        <StatCard
          label="AVG R:R RATIO"
          value={isLoading ? "—" : `${data?.rrRatio ?? 0}x`}
          sub="Reward / Risk"
          icon={BarChart2}
          loading={isLoading}
        />
        <StatCard
          label="CURRENT STREAK"
          value={isLoading ? "—" : streakLabel}
          icon={Zap}
          color={streakColor}
          loading={isLoading}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Win Rate by Ticker — bar chart */}
        <Card className="lg:col-span-3 border border-border/40 bg-card/80">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-sm">
              Win Rate by Ticker
            </CardTitle>
            <p className="font-mono text-[10px] text-muted-foreground">
              Green ≥75% · Blue ≥50% · Red &lt;50%
            </p>
          </CardHeader>
          <CardContent className="pt-0">
            {isLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={data?.byTicker ?? []}
                  margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
                >
                  <XAxis
                    dataKey="symbol"
                    tick={{ fontSize: 9, fontFamily: "monospace", fill: "#6b7280" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 9, fontFamily: "monospace", fill: "#6b7280" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-popover border border-border rounded px-3 py-2 font-mono text-xs shadow-lg">
                          <div className="font-bold text-sm mb-1">{d.symbol}</div>
                          <div className="text-green-400">{d.winRate}% WR</div>
                          <div className="text-muted-foreground">{d.wins}W / {d.losses}L · {d.trades} trades</div>
                        </div>
                      );
                    }}
                  />
                  <ReferenceLine y={75} stroke="#22c55e" strokeDasharray="3 3" strokeOpacity={0.3} />
                  <ReferenceLine y={50} stroke="#3b82f6" strokeDasharray="3 3" strokeOpacity={0.3} />
                  <Bar dataKey="winRate" radius={[3, 3, 0, 0]}>
                    {(data?.byTicker ?? []).map((entry, i) => (
                      <Cell key={i} fill={barColor(entry.winRate)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Monthly Win Rate trend */}
        <Card className="lg:col-span-2 border border-border/40 bg-card/80">
          <CardHeader className="pb-2">
            <CardTitle className="font-mono text-sm">Monthly Win Rate</CardTitle>
            <p className="font-mono text-[10px] text-muted-foreground">Trend over time</p>
          </CardHeader>
          <CardContent className="pt-0">
            {isLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <>
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart
                    data={data?.monthly ?? []}
                    margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 9, fontFamily: "monospace", fill: "#6b7280" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 9, fontFamily: "monospace", fill: "#6b7280" }}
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
                            <div className="font-bold">{d.month}</div>
                            <div className="text-green-400">{d.winRate}% WR</div>
                            <div className="text-muted-foreground">{d.wins}W / {d.total - d.wins}L</div>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine y={50} stroke="#6b7280" strokeDasharray="3 3" strokeOpacity={0.4} />
                    <Line
                      type="monotone"
                      dataKey="winRate"
                      stroke="#22c55e"
                      strokeWidth={2}
                      dot={{ fill: "#22c55e", r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>

                {/* Best month + best ticker callouts */}
                {data && data.monthly.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-border/30">
                    <div>
                      <div className="font-mono text-[10px] text-muted-foreground">BEST MONTH</div>
                      <div className="font-mono text-sm font-bold text-green-400">
                        {data.monthly.reduce((best, m) => m.winRate > best.winRate ? m : best, data.monthly[0])?.winRate}%
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {data.monthly.reduce((best, m) => m.winRate > best.winRate ? m : best, data.monthly[0])?.month}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] text-muted-foreground">BEST TICKER</div>
                      <div className="font-mono text-sm font-bold text-green-400">
                        {topTickers[0]?.symbol} {topTickers[0]?.winRate}%
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {topTickers[0]?.trades} trades
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Ticker breakdown table */}
      <Card className="border border-border/40 bg-card/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="font-mono text-sm">Ticker Breakdown</CardTitle>
            <span className="font-mono text-[10px] text-muted-foreground">
              {data?.byTicker.length ?? 0} tickers · All Trades ({data?.totalTrades ?? 0})
            </span>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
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
                    <th className="text-right pb-2 pr-4">W/L</th>
                    <th className="text-left pb-2 pr-4 w-32">WIN RATE</th>
                    <th className="text-right pb-2 pr-4">AVG WIN</th>
                    <th className="text-right pb-2 pr-4">AVG LOSS</th>
                    <th className="text-right pb-2">AVG R:R</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {(data?.byTicker ?? []).map((row) => {
                    const rr = row.avgLossPct !== 0
                      ? Math.abs(row.avgWinPct / row.avgLossPct).toFixed(2)
                      : "∞";
                    const color = row.winRate >= 75 ? "bg-green-500" : row.winRate >= 50 ? "bg-blue-500" : "bg-red-500";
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
                              <div
                                className={cn("h-full rounded-full transition-all", color)}
                                style={{ width: `${Math.min(100, row.winRate)}%` }}
                              />
                            </div>
                            <span className={cn("text-[11px] font-bold shrink-0", row.winRate >= 75 ? "text-green-400" : row.winRate >= 50 ? "text-blue-400" : "text-red-400")}>
                              {row.winRate}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-4 text-right text-green-400">+{row.avgWinPct}%</td>
                        <td className="py-2.5 pr-4 text-right text-red-400">{row.avgLossPct}%</td>
                        <td className="py-2.5 text-right text-muted-foreground">{rr}x</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
