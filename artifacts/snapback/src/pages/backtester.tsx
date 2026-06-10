import { useState, useMemo, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useProTier } from "@/lib/pro-tier";
import { ProPaywall } from "@/components/pro-gate";
import {
  useSimulateBacktest,
  useRunHistoricalBacktest,
  useGetBacktestResults,
  getGetBacktestResultsQueryKey,
} from "@workspace/api-client-react";
import type { BacktestSimulateResult } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { dipLabelForRsi } from "@/components/dip-meter";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from "recharts";
import { FlaskConical, Play, Database, TrendingUp, TrendingDown, RefreshCw } from "lucide-react";
import { format } from "date-fns";

// ─── Static ticker config for slider defaults ─────────────────────────────────

const TICKER_DEFAULTS: Record<string, { rsiPeriod: number; oversoldLevel: number; takeProfitPct: number; stopLossPct: number }> = {
  // ETFs
  SPY:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 3.5,  stopLossPct: 10.0 },
  QQQ:  { rsiPeriod: 14, oversoldLevel: 43, takeProfitPct: 3.0,  stopLossPct: 10.0 },
  IWM:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 2.2,  stopLossPct: 7.5  },
  GLD:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 5.0,  stopLossPct: 17.0 },
  XLB:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 3.5,  stopLossPct: 11.0 },
  XLY:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 3.0,  stopLossPct: 12.0 },
  XLV:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 3.0,  stopLossPct: 12.0 },
  XLC:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 3.0,  stopLossPct: 10.0 },
  XLU:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 3.0,  stopLossPct: 11.0 },
  XLK:  { rsiPeriod: 14, oversoldLevel: 42, takeProfitPct: 3.0,  stopLossPct: 11.0 },
  // Mega-cap
  AAPL: { rsiPeriod: 14, oversoldLevel: 43, takeProfitPct: 4.0,  stopLossPct: 15.0 },
  MSFT: { rsiPeriod: 14, oversoldLevel: 43, takeProfitPct: 3.5,  stopLossPct: 11.0 },
  GOOG: { rsiPeriod: 14, oversoldLevel: 43, takeProfitPct: 3.5,  stopLossPct: 14.0 },
  AMZN: { rsiPeriod: 14, oversoldLevel: 43, takeProfitPct: 3.2,  stopLossPct: 13.0 },
  META: { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 4.0,  stopLossPct: 12.0 },
  NVDA: { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0,  stopLossPct: 12.0 },
  V:    { rsiPeriod: 14, oversoldLevel: 43, takeProfitPct: 3.0,  stopLossPct: 10.0 },
  JPM:  { rsiPeriod: 14, oversoldLevel: 43, takeProfitPct: 3.0,  stopLossPct: 10.0 },
  // Growth
  TSLA: { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 5.0,  stopLossPct: 15.0 },
  AMD:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 5.0,  stopLossPct: 15.0 },
  PLTR: { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 5.0,  stopLossPct: 15.0 },
  COIN: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 6.0,  stopLossPct: 18.0 },
  MSTR: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 8.0,  stopLossPct: 20.0 },
  MARA: { rsiPeriod: 14, oversoldLevel: 50, takeProfitPct: 8.0,  stopLossPct: 20.0 },
};
const DEFAULT_CONFIG = { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0, stopLossPct: 10.0 };

const SYMBOLS = [
  "QQQ","SPY","AAPL","NVDA","IWM","MSFT","PGR","LLY","COST","WMT",
  "XLB","KO","GOOG","AMZN","GLD","XLY","XLV","XLC","XLU","XLK",
  "TSLA","META","JPM","V","AMD","PLTR","CRWD","SHOP","NFLX","CRM",
  "UBER","ARM","MU","SNOW","DDOG","COIN","SQ","MSTR","HOOD","INTC",
  "BABA","ZM","ROKU","RBLX","SMCI","SOFI","RIVN","MARA",
  "ASTS","RKLB","LUNR","RDW","KTOS","MNTS","LMT","NOC",
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
}) {
  return (
    <Card className="bg-card/60 border-border/50">
      <CardContent className="p-4">
        <div className="text-xs font-mono text-muted-foreground mb-1 tracking-widest">{label}</div>
        <div className={cn("text-2xl font-mono font-bold", color ?? "text-foreground")}>{value}</div>
        {sub && <div className="text-xs font-mono text-muted-foreground mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format: fmt,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  const display = fmt ? fmt(value) : String(value);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono text-muted-foreground tracking-widest">{label}</span>
        <span className="text-sm font-mono font-bold text-primary">{display}</span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
        className="[&>span]:bg-primary"
      />
      <div className="flex justify-between text-[10px] font-mono text-muted-foreground/50">
        <span>{fmt ? fmt(min) : min}</span>
        <span>{fmt ? fmt(max) : max}</span>
      </div>
    </div>
  );
}

// ─── Equity Curve Tooltip ─────────────────────────────────────────────────────

function EquityTooltip({ active, payload }: { active?: boolean; payload?: Array<{ value: number; payload: { status: string } }> }) {
  if (!active || !payload?.length) return null;
  const val = payload[0].value;
  const status = payload[0].payload.status;
  return (
    <div className="bg-card border border-border rounded p-2 text-xs font-mono">
      <div className={cn("font-bold", val >= 0 ? "text-green-400" : "text-red-400")}>
        {val >= 0 ? "+" : ""}{val.toFixed(2)}%
      </div>
      <div className="text-muted-foreground capitalize">{status}</div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function Backtester() {
  const { isPro } = useProTier();
  if (!isPro) return <ProPaywall feature="THE LAB" />;
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"sim" | "history">("sim");

  // Simulator state
  const [symbol, setSymbol] = useState("NVDA");
  const [rsiPeriod, setRsiPeriod] = useState(14);
  const [oversoldLevel, setOversoldLevel] = useState(45);
  const [takeProfitPct, setTakeProfitPct] = useState(3.0);
  const [stopLossPct, setStopLossPct] = useState(12.0);
  const [months, setMonths] = useState(6);
  const [result, setResult] = useState<BacktestSimulateResult | null>(null);

  // Hooks
  const simulate = useSimulateBacktest();
  const runHistorical = useRunHistoricalBacktest();
  const { data: historyResults, isLoading: historyLoading } = useGetBacktestResults({
    query: { queryKey: getGetBacktestResultsQueryKey(), staleTime: 0 },
  });

  const loadTickerDefaults = useCallback((sym: string) => {
    const cfg = TICKER_DEFAULTS[sym] ?? DEFAULT_CONFIG;
    setRsiPeriod(cfg.rsiPeriod);
    setOversoldLevel(cfg.oversoldLevel);
    setTakeProfitPct(cfg.takeProfitPct);
    setStopLossPct(cfg.stopLossPct);
  }, []);

  const handleTickerChange = (sym: string) => {
    setSymbol(sym);
    loadTickerDefaults(sym);
    setResult(null);
  };

  const handleSimulate = () => {
    simulate.mutate(
      { data: { symbol, rsiPeriod, oversoldLevel, takeProfitPct, stopLossPct, months } },
      { onSuccess: (data) => setResult(data) }
    );
  };

  const handleRunHistorical = () => {
    runHistorical.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetBacktestResultsQueryKey() });
        setTab("history");
      },
    });
  };

  // Build equity curve data
  const equityData = useMemo(() => {
    if (!result?.trades) return [];
    let cum = 0;
    const pts: Array<{ trade: number; equity: number; status: string }> = [
      { trade: 0, equity: 0, status: "" },
    ];
    result.trades
      .filter((t) => t.status !== "pending")
      .forEach((t, i) => {
        cum += t.pnlPercent ?? 0;
        pts.push({
          trade: i + 1,
          equity: parseFloat(cum.toFixed(2)),
          status: t.status,
        });
      });
    return pts;
  }, [result]);

  const winRateColor = result
    ? result.stats.winRate >= 65
      ? "text-green-400"
      : result.stats.winRate >= 50
      ? "text-yellow-400"
      : "text-red-400"
    : undefined;

  const pfColor = result
    ? result.stats.profitFactor >= 1.5
      ? "text-green-400"
      : result.stats.profitFactor >= 1.0
      ? "text-yellow-400"
      : "text-red-400"
    : undefined;

  const equityColor =
    equityData.length > 1 && equityData[equityData.length - 1]?.equity >= 0
      ? "#06b6d4"
      : "#f87171";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-1">
          <FlaskConical className="w-6 h-6 text-primary" />
          <h1 className="text-3xl font-mono font-bold tracking-tighter">STRATEGY_LAB</h1>
        </div>
        <p className="text-sm font-mono text-muted-foreground">
          Backtest and optimize the Snapback strategy with custom parameters
        </p>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 border border-border/50 rounded-lg p-1 bg-card/40 w-fit">
        {[
          { key: "sim", label: "SIMULATOR" },
          { key: "history", label: "TRACK RECORD" },
        ].map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key as "sim" | "history")}
            className={cn(
              "px-4 py-1.5 rounded font-mono text-xs tracking-widest transition-colors",
              tab === key
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── SIMULATOR TAB ── */}
      {tab === "sim" && (
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
          {/* Controls */}
          <div className="space-y-5">
            <Card className="bg-card/60 border-border/50">
              <CardContent className="p-5 space-y-5">
                {/* Ticker selector */}
                <div className="space-y-2">
                  <span className="text-xs font-mono text-muted-foreground tracking-widest">TICKER</span>
                  <select
                    value={symbol}
                    onChange={(e) => handleTickerChange(e.target.value)}
                    className="w-full bg-background border border-border/50 rounded px-3 py-2 font-mono text-sm text-foreground focus:outline-none focus:border-primary"
                  >
                    {SYMBOLS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <ParamSlider
                  label="SIGNAL PERIOD"
                  value={rsiPeriod}
                  min={7}
                  max={100}
                  step={1}
                  onChange={setRsiPeriod}
                />
                <ParamSlider
                  label="ENTRY ZONE"
                  value={oversoldLevel}
                  min={15}
                  max={65}
                  step={1}
                  onChange={setOversoldLevel}
                />
                <ParamSlider
                  label="TAKE PROFIT"
                  value={takeProfitPct}
                  min={0.5}
                  max={20}
                  step={0.5}
                  onChange={setTakeProfitPct}
                  format={(v) => `${v}%`}
                />
                <ParamSlider
                  label="STOP LOSS"
                  value={stopLossPct}
                  min={1}
                  max={30}
                  step={0.5}
                  onChange={setStopLossPct}
                  format={(v) => `${v}%`}
                />

                {/* Window buttons */}
                <div className="space-y-2">
                  <span className="text-xs font-mono text-muted-foreground tracking-widest">BACKTEST WINDOW</span>
                  <div className="flex gap-2">
                    {[1, 3, 6, 12].map((m) => (
                      <button
                        key={m}
                        onClick={() => setMonths(m)}
                        className={cn(
                          "flex-1 py-1.5 rounded font-mono text-xs transition-colors border",
                          months === m
                            ? "bg-primary/20 border-primary text-primary"
                            : "border-border/50 text-muted-foreground hover:text-foreground hover:border-border"
                        )}
                      >
                        {m}M
                      </button>
                    ))}
                  </div>
                </div>

                <Button
                  onClick={handleSimulate}
                  disabled={simulate.isPending}
                  className="w-full font-mono bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {simulate.isPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      RUNNING...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 mr-2" />
                      RUN SIMULATION
                    </>
                  )}
                </Button>

                <button
                  onClick={() => loadTickerDefaults(symbol)}
                  className="w-full text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
                >
                  ↺ Reset to {symbol} defaults
                </button>
              </CardContent>
            </Card>
          </div>

          {/* Results */}
          <div className="space-y-5">
            {simulate.isPending && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[...Array(4)].map((_, i) => (
                    <Skeleton key={i} className="h-20 rounded-lg" />
                  ))}
                </div>
                <Skeleton className="h-48 rounded-lg" />
                <Skeleton className="h-48 rounded-lg" />
              </div>
            )}

            {!result && !simulate.isPending && (
              <div className="flex flex-col items-center justify-center h-64 text-center border border-dashed border-border/40 rounded-lg">
                <FlaskConical className="w-10 h-10 text-muted-foreground/30 mb-3" />
                <p className="font-mono text-sm text-muted-foreground">
                  Configure parameters and run a simulation
                </p>
                <p className="font-mono text-xs text-muted-foreground/50 mt-1">
                  Results will appear here
                </p>
              </div>
            )}

            {result && !simulate.isPending && (
              <>
                {/* Primary stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatCard
                    label="WIN RATE"
                    value={`${result.stats.winRate}%`}
                    sub={`${result.stats.wins}W / ${result.stats.losses}L`}
                    color={winRateColor}
                  />
                  <StatCard
                    label="TOTAL TRADES"
                    value={String(result.stats.totalTrades)}
                    sub={`+ ${result.stats.pending} pending`}
                  />
                  <StatCard
                    label="PROFIT FACTOR"
                    value={result.stats.profitFactor === 99 ? "∞" : String(result.stats.profitFactor)}
                    sub="wins ÷ losses pnl"
                    color={pfColor}
                  />
                  <StatCard
                    label="MAX DRAWDOWN"
                    value={`-${result.stats.maxDrawdownPct}%`}
                    sub="peak-to-trough"
                    color="text-red-400"
                  />
                </div>

                {/* Secondary stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatCard
                    label="AVG WIN"
                    value={`+${result.stats.avgWinPct}%`}
                    color="text-green-400"
                  />
                  <StatCard
                    label="AVG LOSS"
                    value={`${result.stats.avgLossPct}%`}
                    color="text-red-400"
                  />
                  <StatCard
                    label="SYMBOL"
                    value={result.symbol}
                  />
                  <StatCard
                    label="R:R RATIO"
                    value={
                      result.stats.avgLossPct !== 0
                        ? (Math.abs(result.stats.avgWinPct / result.stats.avgLossPct)).toFixed(2)
                        : "—"
                    }
                    sub="avg win / avg loss"
                  />
                </div>

                {/* Equity Curve */}
                {equityData.length > 1 && (
                  <Card className="bg-card/60 border-border/50">
                    <CardContent className="p-4">
                      <div className="text-xs font-mono text-muted-foreground tracking-widest mb-3">
                        EQUITY CURVE — CUMULATIVE PnL%
                      </div>
                      <ResponsiveContainer width="100%" height={200}>
                        <LineChart data={equityData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
                          <XAxis
                            dataKey="trade"
                            tick={{ fontFamily: "monospace", fontSize: 10, fill: "#6b7280" }}
                            label={{ value: "Trade #", position: "insideBottomRight", offset: -5, fontSize: 10, fill: "#6b7280", fontFamily: "monospace" }}
                          />
                          <YAxis
                            tick={{ fontFamily: "monospace", fontSize: 10, fill: "#6b7280" }}
                            tickFormatter={(v) => `${v}%`}
                          />
                          <Tooltip content={<EquityTooltip />} />
                          <ReferenceLine y={0} stroke="#ffffff20" strokeDasharray="4 4" />
                          <Line
                            type="monotone"
                            dataKey="equity"
                            stroke={equityColor}
                            strokeWidth={2}
                            dot={false}
                            activeDot={{ r: 4, fill: equityColor }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                )}

                {/* Trade list */}
                <Card className="bg-card/60 border-border/50">
                  <CardContent className="p-4">
                    <div className="text-xs font-mono text-muted-foreground tracking-widest mb-3">
                      TRADE LOG — {result.trades.length} TRADES
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="border-b border-border/30 text-muted-foreground">
                            <th className="text-left pb-2 pr-3">#</th>
                            <th className="text-left pb-2 pr-3">ENTRY DATE</th>
                            <th className="text-right pb-2 pr-3">ENTRY $</th>
                            <th className="text-right pb-2 pr-3">EXIT $</th>
                            <th className="text-right pb-2 pr-3">THE DIP</th>
                            <th className="text-right pb-2 pr-3">PnL%</th>
                            <th className="text-right pb-2">STATUS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.trades.map((t, i) => (
                            <tr
                              key={i}
                              className={cn(
                                "border-b border-border/10",
                                t.status === "won" && "bg-green-950/20",
                                t.status === "lost" && "bg-red-950/20",
                              )}
                            >
                              <td className="py-1.5 pr-3 text-muted-foreground">{i + 1}</td>
                              <td className="py-1.5 pr-3 text-muted-foreground">
                                {format(new Date(t.entryTime), "MMM d, yy")}
                              </td>
                              <td className="py-1.5 pr-3 text-right">${t.entryPrice.toFixed(2)}</td>
                              <td className="py-1.5 pr-3 text-right">
                                {t.exitPrice ? `$${t.exitPrice.toFixed(2)}` : "—"}
                              </td>
                              <td className="py-1.5 pr-3 text-right">
                                <span className={cn("text-[10px]", dipLabelForRsi(t.rsiAtEntry).color)}>
                                  {dipLabelForRsi(t.rsiAtEntry).label}
                                </span>
                              </td>
                              <td className={cn(
                                "py-1.5 pr-3 text-right font-bold",
                                t.pnlPercent != null && t.pnlPercent > 0 ? "text-green-400" : "text-red-400",
                                t.pnlPercent == null && "text-muted-foreground"
                              )}>
                                {t.pnlPercent != null
                                  ? `${t.pnlPercent > 0 ? "+" : ""}${t.pnlPercent.toFixed(2)}%`
                                  : "—"}
                              </td>
                              <td className="py-1.5 text-right">
                                <span className={cn(
                                  "px-1.5 py-0.5 rounded text-[10px] uppercase",
                                  t.status === "won" && "bg-green-500/20 text-green-400",
                                  t.status === "lost" && "bg-red-500/20 text-red-400",
                                  t.status === "pending" && "bg-yellow-500/20 text-yellow-400",
                                )}>
                                  {t.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── TRACK RECORD TAB ── */}
      {tab === "history" && (
        <div className="space-y-5">
          {/* Info banner */}
          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1">
                <p className="font-mono text-sm text-foreground font-semibold mb-1">
                  Historical Backtest Data
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  Seed 6 months of historical signals for all 55 tickers using the current strategy
                  parameters. This data is kept separate from live signals and is for review only.
                </p>
              </div>
              <Button
                onClick={handleRunHistorical}
                disabled={runHistorical.isPending}
                className="font-mono shrink-0 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {runHistorical.isPending ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    SEEDING...
                  </>
                ) : (
                  <>
                    <Database className="w-4 h-4 mr-2" />
                    SEED 6 MONTHS
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {runHistorical.isPending && (
            <Card className="bg-card/60 border-border/50">
              <CardContent className="p-6 text-center">
                <RefreshCw className="w-6 h-6 text-primary mx-auto mb-3 animate-spin" />
                <p className="font-mono text-sm text-foreground mb-1">Seeding historical data...</p>
                <p className="font-mono text-xs text-muted-foreground">
                  Fetching 6 months of 30-min bars for 55 tickers from Polygon. This takes ~30 seconds.
                </p>
              </CardContent>
            </Card>
          )}

          {!historyResults?.length && !historyLoading && !runHistorical.isPending && (
            <div className="flex flex-col items-center justify-center h-48 text-center border border-dashed border-border/40 rounded-lg">
              <Database className="w-8 h-8 text-muted-foreground/30 mb-3" />
              <p className="font-mono text-sm text-muted-foreground">No historical data seeded yet</p>
              <p className="font-mono text-xs text-muted-foreground/50 mt-1">
                Click "Seed 6 Months" to generate the track record
              </p>
            </div>
          )}

          {historyLoading && (
            <div className="space-y-2">
              {[...Array(8)].map((_, i) => (
                <Skeleton key={i} className="h-10 rounded" />
              ))}
            </div>
          )}

          {historyResults && historyResults.length > 0 && (
            <>
              {/* Summary stats */}
              {(() => {
                const total = historyResults.reduce((s, r) => s + r.trades, 0);
                const totalWins = historyResults.reduce((s, r) => s + r.wins, 0);
                const overallWR = total > 0 ? (totalWins / total) * 100 : 0;
                const avgPnl = historyResults.length > 0
                  ? historyResults.reduce((s, r) => s + r.avgPnlPct, 0) / historyResults.length
                  : 0;
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <StatCard label="TICKERS SEEDED" value={String(historyResults.length)} />
                    <StatCard label="TOTAL TRADES" value={String(total)} />
                    <StatCard
                      label="OVERALL WIN RATE"
                      value={`${overallWR.toFixed(1)}%`}
                      color={overallWR >= 60 ? "text-green-400" : overallWR >= 50 ? "text-yellow-400" : "text-red-400"}
                    />
                    <StatCard
                      label="AVG PnL/TRADE"
                      value={`${avgPnl >= 0 ? "+" : ""}${avgPnl.toFixed(2)}%`}
                      color={avgPnl >= 0 ? "text-green-400" : "text-red-400"}
                    />
                  </div>
                );
              })()}

              {/* Results table */}
              <Card className="bg-card/60 border-border/50">
                <CardContent className="p-4">
                  <div className="text-xs font-mono text-muted-foreground tracking-widest mb-3">
                    PER-TICKER RESULTS — SORTED BY WIN RATE
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono">
                      <thead>
                        <tr className="border-b border-border/30 text-muted-foreground">
                          <th className="text-left pb-2 pr-4">SYMBOL</th>
                          <th className="text-left pb-2 pr-4 hidden sm:table-cell">NAME</th>
                          <th className="text-right pb-2 pr-4">TRADES</th>
                          <th className="text-right pb-2 pr-4">WIN RATE</th>
                          <th className="text-right pb-2 pr-4">AVG PnL%</th>
                          <th className="text-right pb-2">W / L</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historyResults.map((r) => (
                          <tr key={r.symbol} className="border-b border-border/10 hover:bg-card/40">
                            <td className="py-2 pr-4 font-bold text-primary">{r.symbol}</td>
                            <td className="py-2 pr-4 text-muted-foreground hidden sm:table-cell truncate max-w-[140px]">
                              {r.name}
                            </td>
                            <td className="py-2 pr-4 text-right">{r.trades}</td>
                            <td className={cn(
                              "py-2 pr-4 text-right font-bold",
                              r.winRate >= 65 ? "text-green-400" : r.winRate >= 50 ? "text-yellow-400" : "text-red-400"
                            )}>
                              {r.winRate}%
                            </td>
                            <td className={cn(
                              "py-2 pr-4 text-right",
                              r.avgPnlPct >= 0 ? "text-green-400" : "text-red-400"
                            )}>
                              {r.avgPnlPct >= 0 ? "+" : ""}{r.avgPnlPct}%
                            </td>
                            <td className="py-2 text-right text-muted-foreground">
                              <span className="text-green-400">{r.wins}</span>
                              {" / "}
                              <span className="text-red-400">{r.losses}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}
    </div>
  );
}
