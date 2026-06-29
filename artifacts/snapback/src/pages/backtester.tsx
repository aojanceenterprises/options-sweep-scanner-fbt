import { useState, useMemo, useRef } from "react";
import { useProTier } from "@/lib/pro-tier";
import { useAuth } from "@/lib/auth";
import { ProPaywall } from "@/components/pro-gate";
import { useSimulateBacktest } from "@workspace/api-client-react";
import type { BacktestSimulateResult } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { dipLabelForRsi } from "@/components/dip-meter";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from "recharts";
import { FlaskConical, Play, Search, RefreshCw, ExternalLink, Send, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { useLocation } from "wouter";

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL as string;

function authHeader() {
  return { Authorization: `Bearer ${localStorage.getItem("bdt_session_token") ?? ""}` };
}

type DynTicker = { id: string; symbol: string; name: string; rsiPeriod: number; oversoldLevel: number; bigDipperLevel: number; takeProfitPct: number; stopLossPct: number };

const BLANK_FORM = { symbol: "", name: "", rsiPeriod: "14", oversoldLevel: "40", bigDipperLevel: "36", takeProfitPct: "3.0", stopLossPct: "8.0" };

function AdminWatchlistSection() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...BLANK_FORM });
  const [addErr, setAddErr] = useState<string | null>(null);

  const { data: tickers = [], isLoading } = useQuery<DynTicker[]>({
    queryKey: ["lab-dyn-tickers"],
    queryFn: async () => {
      const res = await fetch("/api/admin/tickers", { headers: authHeader() });
      return res.json();
    },
  });

  const removeTicker = useMutation({
    mutationFn: async (symbol: string) => {
      await fetch(`/api/admin/tickers/${symbol}`, { method: "DELETE", headers: authHeader() });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["lab-dyn-tickers"] }),
  });

  const [adding, setAdding] = useState(false);
  async function submitAdd() {
    const sym = form.symbol.trim().toUpperCase();
    if (!sym || !form.name.trim()) { setAddErr("Symbol and name are required"); return; }
    setAdding(true);
    setAddErr(null);
    try {
      const res = await fetch("/api/admin/tickers", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({
          symbol: sym,
          name: form.name.trim(),
          rsiPeriod: Number(form.rsiPeriod),
          oversoldLevel: Number(form.oversoldLevel),
          bigDipperLevel: Number(form.bigDipperLevel),
          takeProfitPct: Number(form.takeProfitPct),
          stopLossPct: Number(form.stopLossPct),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAddErr(err.error ?? "Failed");
      } else {
        qc.invalidateQueries({ queryKey: ["lab-dyn-tickers"] });
        setForm({ ...BLANK_FORM });
        setShowForm(false);
      }
    } finally {
      setAdding(false);
    }
  }

  return (
    <Card className="bg-card/40 border-primary/20 mt-4">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-[10px] text-primary/70 tracking-widest mb-0.5">ADMIN ONLY</div>
            <div className="font-mono font-black text-base tracking-tight">MANAGE WATCHLIST</div>
            <p className="font-mono text-xs text-muted-foreground mt-1">
              Add any ticker to the live scanner. It will appear on the watchlist and receive signals immediately.
            </p>
          </div>
          <button
            onClick={() => { setShowForm(s => !s); setAddErr(null); }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg font-mono font-bold text-xs border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            ADD TICKER
          </button>
        </div>

        {/* Add form */}
        {showForm && (
          <div className="p-3 bg-background/60 rounded-lg border border-border/40 space-y-3">
            <div className="font-mono text-[10px] text-primary/60 tracking-widest">NEW TICKER CONFIG</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: "symbol",       label: "SYMBOL",           type: "text" },
                { key: "name",         label: "COMPANY NAME",     type: "text" },
                { key: "rsiPeriod",    label: "RSI PERIOD",       type: "number" },
                { key: "oversoldLevel",label: "LITTLE DIP LEVEL", type: "number" },
                { key: "bigDipperLevel", label: "BIG DIP LEVEL",  type: "number" },
                { key: "takeProfitPct",  label: "TAKE PROFIT %",  type: "number" },
                { key: "stopLossPct",    label: "STOP LOSS %",    type: "number" },
              ].map(({ key, label, type }) => (
                <div key={key} className={key === "name" ? "col-span-2 sm:col-span-2" : ""}>
                  <label className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">{label}</label>
                  <input
                    type={type}
                    step={key.includes("Pct") ? "0.1" : "1"}
                    value={form[key as keyof typeof form]}
                    onChange={e => setForm(f => ({ ...f, [key]: key === "symbol" ? e.target.value.toUpperCase() : e.target.value }))}
                    className="w-full bg-background border border-border/40 rounded px-2 py-1.5 font-mono text-xs focus:outline-none focus:border-primary/50 mt-0.5"
                  />
                </div>
              ))}
            </div>
            {addErr && <p className="font-mono text-xs text-destructive">{addErr}</p>}
            <div className="flex gap-2">
              <button onClick={submitAdd} disabled={adding}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded font-mono text-xs font-bold bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50">
                <CheckCircle2 className="w-3 h-3" />
                {adding ? "ADDING..." : "ADD TO WATCHLIST"}
              </button>
              <button onClick={() => { setShowForm(false); setAddErr(null); setForm({ ...BLANK_FORM }); }}
                className="px-3 py-1.5 rounded font-mono text-xs text-muted-foreground border border-border/40 hover:text-foreground">
                CANCEL
              </button>
            </div>
          </div>
        )}

        {/* Current dynamic tickers */}
        {isLoading && <div className="font-mono text-xs text-muted-foreground/50">Loading...</div>}
        {!isLoading && tickers.length === 0 && !showForm && (
          <p className="font-mono text-xs text-muted-foreground/50 text-center py-4">No custom tickers added yet</p>
        )}
        {tickers.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] text-muted-foreground/40 tracking-widest">CUSTOM TICKERS ({tickers.length})</div>
            {tickers.map(t => (
              <div key={t.id} className="flex items-center gap-3 px-2.5 py-1.5 rounded border border-border/30 bg-card/30">
                <span className="font-mono font-black text-sm text-primary w-16 shrink-0">{t.symbol}</span>
                <span className="font-mono text-xs text-muted-foreground flex-1 truncate">{t.name}</span>
                <span className="font-mono text-[10px] text-muted-foreground/40">
                  RSI{t.rsiPeriod} · OB{t.oversoldLevel}/{t.bigDipperLevel} · TP{t.takeProfitPct}% SL{t.stopLossPct}%
                </span>
                <button onClick={() => removeTicker.mutate(t.symbol)}
                  className="p-1 text-muted-foreground/30 hover:text-destructive transition-colors shrink-0">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// BDT default params — same engine used across the watchlist
const DEFAULT_PARAMS = { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0, stopLossPct: 12.0, months: 12 };

// Tickers actively tracked on the BDT dashboard (live chart + signals available)
const WATCHLIST = new Set([
  "AAPL","AMD","AMZN","AMZU","ARM","ASTS","AVGO","BA","BABA","COST","CRM","DDOG",
  "GDX","GLD","GOOGL","HOOD","IONQ","IWM","JPM","KTOS","LUNR","META","MSFT","MSFU",
  "MSTR","NASA","NFLX","NVDA","NVDL","ORCL","PANW","PGR","PLTR","RBLX","RDW","RKLB",
  "RTX","SHOP","SLV","SOXL","SPCX","SPXL","SPY","TQQQ","TSLA","TSLL","UBER","UFO",
  "V","WMT","XLB","XLC","XLE","XLF","XLI","XLK","XLU","XLY","ZM",
]);

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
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

// ─── Equity Curve Tooltip ─────────────────────────────────────────────────────

function EquityTooltip({ active, payload }: { active?: boolean; payload?: Array<{ value: number; payload: { status: string } }> }) {
  if (!active || !payload?.length) return null;
  const val = payload[0].value;
  return (
    <div className="bg-card border border-border rounded p-2 text-xs font-mono">
      <div className={cn("font-bold", val >= 0 ? "text-green-400" : "text-red-400")}>
        {val >= 0 ? "+" : ""}{val.toFixed(2)}%
      </div>
      <div className="text-muted-foreground capitalize">{payload[0].payload.status}</div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function Backtester() {
  const { isPro } = useProTier();
  const { user } = useAuth();
  const isAdmin = !!user && user.email === ADMIN_EMAIL;
  if (!isPro) return <ProPaywall feature="THE LAB" vipOnly />;

  const [, navigate] = useLocation();
  const [input, setInput] = useState("");
  const [symbol, setSymbol] = useState("");
  const [result, setResult] = useState<BacktestSimulateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [reqSymbol, setReqSymbol]   = useState("");
  const [reqNotes, setReqNotes]     = useState("");
  const [reqSending, setReqSending] = useState(false);
  const [reqDone, setReqDone]       = useState(false);
  const [reqError, setReqError]     = useState<string | null>(null);

  async function submitTickerRequest() {
    const sym = reqSymbol.trim().toUpperCase();
    if (!sym || reqSending) return;
    setReqSending(true);
    setReqError(null);
    try {
      const res = await fetch("/api/ticker-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("bdt_session_token") ?? ""}`,
        },
        body: JSON.stringify({ symbol: sym, notes: reqNotes.trim() || undefined }),
      });
      if (!res.ok) throw new Error("Failed to submit");
      setReqDone(true);
      setReqSymbol("");
      setReqNotes("");
    } catch {
      setReqError("Could not submit. Try again.");
    } finally {
      setReqSending(false);
    }
  }

  const simulate = useSimulateBacktest();

  const handleRun = () => {
    const sym = input.trim().toUpperCase();
    if (!sym) return;
    setError(null);
    setResult(null);
    setSymbol(sym);
    simulate.mutate(
      { data: { symbol: sym, ...DEFAULT_PARAMS } },
      {
        onSuccess: (data) => {
          if (data.stats.totalTrades === 0) {
            setError(`No signals found for ${sym} in the last 12 months. The ticker may be too new, illiquid, or the Dip never reached the entry zone.`);
          } else {
            setResult(data);
          }
        },
        onError: () => {
          setError(`Could not fetch data for "${sym}". Check that it's a valid US stock or ETF ticker.`);
        },
      }
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleRun();
  };

  const equityData = useMemo(() => {
    if (!result?.trades) return [];
    let cum = 0;
    const pts: Array<{ trade: number; equity: number; status: string }> = [{ trade: 0, equity: 0, status: "" }];
    result.trades.filter((t) => t.status !== "pending").forEach((t, i) => {
      cum += t.pnlPercent ?? 0;
      pts.push({ trade: i + 1, equity: parseFloat(cum.toFixed(2)), status: t.status });
    });
    return pts;
  }, [result]);

  const winRateColor = result
    ? result.stats.winRate >= 65 ? "text-green-400" : result.stats.winRate >= 50 ? "text-yellow-400" : "text-red-400"
    : undefined;

  const pfColor = result
    ? result.stats.profitFactor >= 1.5 ? "text-green-400" : result.stats.profitFactor >= 1.0 ? "text-yellow-400" : "text-red-400"
    : undefined;

  const equityColor =
    equityData.length > 1 && equityData[equityData.length - 1]?.equity >= 0 ? "#06b6d4" : "#f87171";

  return (
    <div className="space-y-7 animate-in fade-in duration-500">

      {/* Header */}
      <div>
        <p className="font-mono text-[10px] text-muted-foreground/50 tracking-[0.3em] mb-1">BIG DIPPER TRADES</p>
        <div className="flex items-center gap-3 mb-1">
          <FlaskConical className="w-6 h-6 text-primary" />
          <h1 className="text-3xl font-mono font-bold tracking-tighter">THE LAB</h1>
        </div>
        <p className="font-mono text-xs text-muted-foreground/60">
          Enter any US stock or ETF — see how the BDT strategy would have performed over the last 12 months
        </p>
      </div>

      {/* Search */}
      <div className="max-w-xl">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" />
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value.toUpperCase())}
              onKeyDown={handleKeyDown}
              placeholder="Enter a ticker — e.g. AAPL, MSFT, GLD..."
              maxLength={10}
              className="w-full bg-card/60 border border-border/50 rounded-xl pl-9 pr-4 py-3.5 font-mono text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 focus:bg-card/80 transition-all"
            />
          </div>
          <button
            onClick={handleRun}
            disabled={simulate.isPending || !input.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 font-mono text-sm font-bold text-primary-foreground transition hover:bg-primary/80 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {simulate.isPending ? (
              <><RefreshCw className="w-4 h-4 animate-spin" /> RUNNING</>
            ) : (
              <><Play className="w-4 h-4" /> RUN</>
            )}
          </button>
        </div>
        <p className="font-mono text-[10px] text-muted-foreground/40 mt-2 ml-1">
          Uses BDT's standard strategy parameters · 12-month backtest window
        </p>
      </div>

      {/* Loading skeletons */}
      {simulate.isPending && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
          </div>
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
        </div>
      )}

      {/* Error */}
      {error && !simulate.isPending && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-5 py-4 font-mono text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Results */}
      {result && !simulate.isPending && (
        <div className="space-y-5">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-mono font-black text-xl tracking-tighter">{symbol}</span>
            <span className="font-mono text-xs text-muted-foreground/50">· 12-month backtest · BDT strategy</span>
            {WATCHLIST.has(symbol) && (
              <button
                onClick={() => navigate(`/tickers/${symbol}`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-xs text-primary transition hover:bg-primary/20 hover:border-primary/50"
              >
                <ExternalLink className="w-3 h-3" />
                View Live Chart
              </button>
            )}
          </div>

          {/* Primary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="WIN RATE" value={`${result.stats.winRate}%`} sub={`${result.stats.wins}W / ${result.stats.losses}L`} color={winRateColor} />
            <StatCard label="TOTAL TRADES" value={String(result.stats.totalTrades)} sub={`+ ${result.stats.pending} pending`} />
            <StatCard label="PROFIT FACTOR" value={result.stats.profitFactor === 99 ? "∞" : String(result.stats.profitFactor)} sub="wins ÷ losses pnl" color={pfColor} />
            <StatCard label="MAX DRAWDOWN" value={`-${result.stats.maxDrawdownPct}%`} sub="peak-to-trough" color="text-red-400" />
          </div>

          {/* Secondary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="AVG WIN" value={`+${result.stats.avgWinPct}%`} color="text-green-400" />
            <StatCard label="AVG LOSS" value={`${result.stats.avgLossPct}%`} color="text-red-400" />
            <StatCard label="R:R RATIO" value={result.stats.avgLossPct !== 0 ? (Math.abs(result.stats.avgWinPct / result.stats.avgLossPct)).toFixed(2) : "—"} sub="avg win / avg loss" />
            <StatCard label="PENDING" value={String(result.stats.pending)} sub="open / not yet closed" />
          </div>

          {/* Equity Curve */}
          {equityData.length > 1 && (
            <Card className="bg-card/60 border-border/50">
              <CardContent className="p-4">
                <div className="text-xs font-mono text-muted-foreground tracking-widest mb-3">EQUITY CURVE — CUMULATIVE PnL%</div>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={equityData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff08" />
                    <XAxis dataKey="trade" tick={{ fontFamily: "monospace", fontSize: 10, fill: "#6b7280" }} label={{ value: "Trade #", position: "insideBottomRight", offset: -5, fontSize: 10, fill: "#6b7280", fontFamily: "monospace" }} />
                    <YAxis tick={{ fontFamily: "monospace", fontSize: 10, fill: "#6b7280" }} tickFormatter={(v) => `${v}%`} />
                    <Tooltip content={<EquityTooltip />} />
                    <ReferenceLine y={0} stroke="#ffffff20" strokeDasharray="4 4" />
                    <Line type="monotone" dataKey="equity" stroke={equityColor} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: equityColor }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Trade log */}
          <Card className="bg-card/60 border-border/50">
            <CardContent className="p-4">
              <div className="text-xs font-mono text-muted-foreground tracking-widest mb-3">
                TRADE LOG — {result.trades.length} SIGNALS
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/30 text-muted-foreground">
                      <th className="text-left pb-2 pr-3">#</th>
                      <th className="text-left pb-2 pr-3">DATE</th>
                      <th className="text-right pb-2 pr-3">ENTRY $</th>
                      <th className="text-right pb-2 pr-3">EXIT $</th>
                      <th className="text-right pb-2 pr-3">THE DIP</th>
                      <th className="text-right pb-2 pr-3">PnL%</th>
                      <th className="text-right pb-2">RESULT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.trades.map((t, i) => (
                      <tr key={i} className={cn("border-b border-border/10", t.status === "won" && "bg-green-950/20", t.status === "lost" && "bg-red-950/20")}>
                        <td className="py-1.5 pr-3 text-muted-foreground">{i + 1}</td>
                        <td className="py-1.5 pr-3 text-muted-foreground">{format(new Date(t.entryTime), "MMM d, yy")}</td>
                        <td className="py-1.5 pr-3 text-right">${t.entryPrice.toFixed(2)}</td>
                        <td className="py-1.5 pr-3 text-right">{t.exitPrice ? `$${t.exitPrice.toFixed(2)}` : "—"}</td>
                        <td className="py-1.5 pr-3 text-right">
                          <span className={cn("text-[10px]", dipLabelForRsi(t.rsiAtEntry).color)}>{dipLabelForRsi(t.rsiAtEntry).label}</span>
                        </td>
                        <td className={cn("py-1.5 pr-3 text-right font-bold", t.pnlPercent != null && t.pnlPercent > 0 ? "text-green-400" : "text-red-400", t.pnlPercent == null && "text-muted-foreground")}>
                          {t.pnlPercent != null ? `${t.pnlPercent > 0 ? "+" : ""}${t.pnlPercent.toFixed(2)}%` : "—"}
                        </td>
                        <td className="py-1.5 text-right">
                          <span className={cn("px-1.5 py-0.5 rounded text-[10px] uppercase", t.status === "won" && "bg-green-500/20 text-green-400", t.status === "lost" && "bg-red-500/20 text-red-400", t.status === "pending" && "bg-muted/30 text-muted-foreground")}>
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
        </div>
      )}

      {/* Empty state */}
      {!result && !simulate.isPending && !error && (
        <div className="flex flex-col items-center justify-center h-64 text-center border border-dashed border-border/30 rounded-2xl">
          <FlaskConical className="w-10 h-10 text-muted-foreground/20 mb-3" />
          <p className="font-mono text-sm text-muted-foreground/60">Enter any ticker above to run the BDT strategy</p>
          <p className="font-mono text-[10px] text-muted-foreground/30 mt-1">Works on any US stock or ETF</p>
        </div>
      )}

      {/* ─── Request a Ticker ─────────────────────────────────────────── */}
      <Card className="bg-card/40 border-border/50 mt-4">
        <CardContent className="p-5 space-y-4">
          <div>
            <div className="font-mono text-[10px] text-primary/70 tracking-widest mb-0.5">VIP EXCLUSIVE</div>
            <div className="font-mono font-black text-base tracking-tight">REQUEST A TICKER</div>
            <p className="font-mono text-xs text-muted-foreground mt-1">
              Found a setup that looks promising? Request it and we'll evaluate adding it to the BDT watchlist.
            </p>
          </div>

          {reqDone ? (
            <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3 font-mono text-xs text-green-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Request submitted! We'll evaluate it and be in touch.
              <button onClick={() => setReqDone(false)} className="ml-auto text-muted-foreground hover:text-foreground">+</button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={reqSymbol}
                onChange={e => setReqSymbol(e.target.value.toUpperCase())}
                onKeyDown={e => e.key === "Enter" && submitTickerRequest()}
                placeholder="TICKER"
                maxLength={10}
                className="w-full sm:w-32 bg-background border border-border rounded-lg px-3 py-2 font-mono text-sm font-bold uppercase focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/30 transition-colors"
              />
              <input
                value={reqNotes}
                onChange={e => setReqNotes(e.target.value)}
                placeholder="Why is it a good fit? (optional)"
                maxLength={300}
                className="flex-1 bg-background border border-border rounded-lg px-3 py-2 font-mono text-xs focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/30 transition-colors"
              />
              <button
                onClick={submitTickerRequest}
                disabled={!reqSymbol.trim() || reqSending}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg font-mono font-bold text-xs tracking-wide disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 transition-opacity shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {reqSending ? "SENDING..." : "REQUEST"}
              </button>
            </div>
          )}

          {reqError && (
            <p className="font-mono text-xs text-destructive">{reqError}</p>
          )}
        </CardContent>
      </Card>

      {/* Admin-only watchlist manager */}
      {isAdmin && <AdminWatchlistSection />}

    </div>
  );
}
