import { useParams } from "wouter";
import { useGetTickerDetail, useGetTickerCandles, useGetAiInsight, getGetTickerDetailQueryKey, getGetTickerCandlesQueryKey, getGetAiInsightQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatPrice, formatDate, formatWinRate } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { StatusIndicator } from "@/components/status-indicator";
import { BrainCircuit, Activity, ChevronLeft } from "lucide-react";
import { Link } from "wouter";
import {
  ComposedChart,
  LineChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell
} from "recharts";
import { cn } from "@/lib/utils";

export default function TickerDetail() {
  const { symbol } = useParams();
  const safeSymbol = symbol || "";

  const { data: ticker, isLoading: loadingTicker } = useGetTickerDetail(safeSymbol, {
    query: { enabled: !!safeSymbol, queryKey: getGetTickerDetailQueryKey(safeSymbol) }
  });

  const { data: candles, isLoading: loadingCandles } = useGetTickerCandles(safeSymbol, {
    query: { enabled: !!safeSymbol, queryKey: getGetTickerCandlesQueryKey(safeSymbol) }
  });

  const { data: aiInsight, isLoading: loadingAi } = useGetAiInsight(safeSymbol, {
    query: { enabled: !!safeSymbol && ticker?.signalStatus === "active", queryKey: getGetAiInsightQueryKey(safeSymbol) }
  });

  // Prepare chart data
  const chartData = candles?.map(c => {
    const isUp = c.close >= c.open;
    return {
      ...c,
      barBottom: Math.min(c.open, c.close),
      barTop: Math.max(c.open, c.close),
      color: isUp ? "hsl(142 71% 45%)" : "hsl(0 84% 60%)",
      timeFormatted: format(new Date(c.time), "HH:mm")
    };
  }) || [];

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <Link href="/tickers" className="text-muted-foreground hover:text-foreground font-mono text-sm flex items-center w-fit">
        <ChevronLeft className="w-4 h-4 mr-1" /> BACK_TO_WATCHLIST
      </Link>

      {loadingTicker || !ticker ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="flex flex-col md:flex-row justify-between md:items-end gap-4 border-b border-border pb-6">
          <div>
            <div className="flex items-center gap-4 mb-2">
              <h1 className="text-4xl font-mono font-bold tracking-tighter">{ticker.symbol}</h1>
              <TierBadge tier={ticker.tier} tierName={ticker.tierName} />
              <StatusIndicator status={ticker.signalStatus} />
            </div>
            <p className="text-muted-foreground font-mono">{ticker.name}</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-right">
            <div>
              <div className="text-xs font-mono text-muted-foreground">LAST_PRICE</div>
              <div className="text-xl font-mono font-bold">{formatPrice(ticker.lastPrice)}</div>
            </div>
            <div>
              <div className="text-xs font-mono text-muted-foreground">CHANGE</div>
              <div className={cn("text-xl font-mono font-bold", ticker.changePercent >= 0 ? "text-green-500" : "text-destructive")}>
                {formatPercent(ticker.changePercent)}
              </div>
            </div>
            <div>
              <div className="text-xs font-mono text-muted-foreground">RSI</div>
              <div className={cn("text-xl font-mono font-bold", ticker.rsi < ticker.config.oversoldLevel ? "text-primary" : "")}>
                {ticker.rsi.toFixed(1)}
              </div>
            </div>
            <div>
              <div className="text-xs font-mono text-muted-foreground">WIN_RATE</div>
              <div className="text-xl font-mono font-bold">{formatWinRate(ticker.winRate)}</div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Charts */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="py-3 px-4 border-b border-border">
              <CardTitle className="text-xs font-mono text-muted-foreground">PRICE_ACTION [30M]</CardTitle>
            </CardHeader>
            <CardContent className="p-0 pt-4 h-[400px]">
              {loadingCandles ? (
                <div className="w-full h-full flex items-center justify-center text-muted-foreground font-mono">LOADING_DATA...</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="timeFormatted" stroke="var(--color-muted-foreground)" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis domain={['auto', 'auto']} stroke="var(--color-muted-foreground)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={val => `$${val}`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'var(--color-card)', border: '1px solid var(--color-border)' }}
                      itemStyle={{ fontFamily: 'monospace' }}
                      labelStyle={{ fontFamily: 'monospace', color: 'var(--color-muted-foreground)' }}
                    />
                    
                    {/* Wicks */}
                    <Bar dataKey="high" fill="transparent">
                      {chartData.map((entry, index) => (
                        <Cell key={`wick-${index}`} fill="transparent" />
                      ))}
                    </Bar>
                    {/* We approximate candles with error bars or stacked bars. For simplicity, just use a custom shaped bar or regular bars */}
                    <Bar dataKey="barTop" stackId="a" fill="transparent" />
                    <Bar dataKey="barBottom" stackId="a" fill="transparent">
                       {chartData.map((entry, index) => (
                        <Cell key={`body-${index}`} fill={entry.color} />
                      ))}
                    </Bar>

                    {ticker?.signalStatus === "active" && ticker.entryPrice && (
                      <ReferenceLine y={ticker.entryPrice} stroke="#fff" strokeDasharray="3 3" label={{ position: 'insideTopLeft', value: 'ENTRY', fill: '#fff', fontSize: 10 }} />
                    )}
                    {ticker?.signalStatus === "active" && ticker.stopLoss && (
                      <ReferenceLine y={ticker.stopLoss} stroke="hsl(var(--destructive))" strokeDasharray="3 3" label={{ position: 'insideBottomLeft', value: 'SL', fill: 'hsl(var(--destructive))', fontSize: 10 }} />
                    )}
                    {ticker?.signalStatus === "active" && ticker.takeProfit && (
                      <ReferenceLine y={ticker.takeProfit} stroke="hsl(142 71% 45%)" strokeDasharray="3 3" label={{ position: 'insideTopLeft', value: 'TP', fill: 'hsl(142 71% 45%)', fontSize: 10 }} />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-2 px-4 border-b border-border">
              <CardTitle className="text-xs font-mono text-muted-foreground flex justify-between">
                <span>RSI_MOMENTUM</span>
                <span className="text-primary">LVL: {ticker?.config.oversoldLevel}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 pt-2 h-[150px]">
              {loadingCandles ? null : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="timeFormatted" hide />
                    <YAxis domain={[0, 100]} stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'var(--color-card)', border: '1px solid var(--color-border)' }}
                      itemStyle={{ fontFamily: 'monospace' }}
                      labelStyle={{ fontFamily: 'monospace' }}
                    />
                    <ReferenceLine y={30} stroke="var(--color-primary)" strokeDasharray="3 3" opacity={0.5} />
                    <ReferenceLine y={70} stroke="var(--color-muted-foreground)" strokeDasharray="3 3" opacity={0.5} />
                    <Line type="monotone" dataKey="rsi" stroke="var(--color-primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar panels */}
        <div className="space-y-6">
          {ticker?.signalStatus === "active" && (
            <Card className="border-primary bg-primary/5 shadow-[0_0_20px_rgba(6,182,212,0.1)]">
              <CardHeader className="py-3 px-4 border-b border-primary/20">
                <CardTitle className="text-sm font-mono text-primary flex items-center gap-2">
                  <Activity className="w-4 h-4" /> ACTIVE_TARGET_PARAMETERS
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-mono text-muted-foreground">ENTRY</div>
                    <div className="font-mono text-lg">{formatPrice(ticker.entryPrice)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-muted-foreground">TRIGGER_TIME</div>
                    <div className="font-mono text-sm">{formatDate(ticker.signalTime)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-green-500">TAKE_PROFIT</div>
                    <div className="font-mono text-lg">{formatPrice(ticker.takeProfit)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-destructive">STOP_LOSS</div>
                    <div className="font-mono text-lg">{formatPrice(ticker.stopLoss)}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {ticker?.signalStatus === "active" && aiInsight && (
            <Card className="bg-card/80 backdrop-blur">
              <CardHeader className="py-3 px-4 border-b border-border">
                <CardTitle className="text-sm font-mono text-purple-400 flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4" /> AI_INSIGHT
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 text-sm font-mono leading-relaxed text-muted-foreground">
                {aiInsight.insight}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="py-3 px-4 border-b border-border">
              <CardTitle className="text-xs font-mono text-muted-foreground">RECENT_SIGNALS</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {ticker?.recentSignals.map(sig => (
                  <div key={sig.id} className="p-3 flex justify-between items-center text-sm font-mono">
                    <div>
                      <div className="text-muted-foreground text-xs">{formatDate(sig.entryTime)}</div>
                      <div className={cn(
                        "font-bold mt-1 uppercase",
                        sig.status === "won" ? "text-blue-500" :
                        sig.status === "lost" ? "text-destructive" : "text-yellow-500"
                      )}>{sig.status}</div>
                    </div>
                    <div className="text-right">
                      {sig.pnlPercent != null ? (
                        <div className={sig.pnlPercent > 0 ? "text-green-500" : "text-destructive"}>
                          {formatPercent(sig.pnlPercent)}
                        </div>
                      ) : "—"}
                    </div>
                  </div>
                ))}
                {ticker?.recentSignals.length === 0 && (
                  <div className="p-6 text-center text-muted-foreground font-mono text-xs">NO_HISTORY</div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

import { format } from "date-fns";