import { useState } from "react";
import { useListSignals, getListSignalsQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TierBadge } from "@/components/tier-badge";
import { Link } from "wouter";
import { Trophy, AlertTriangle, Zap, Clock, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import { format, formatDistanceStrict } from "date-fns";

// ─── Logo ────────────────────────────────────────────────────────────────────

function TickerLogo({ symbol, size = 52 }: { symbol: string; size?: number }) {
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

// ─── Option Price Estimation (Black-Scholes, no external calls) ───────────────

const VOL_MAP: Record<string, number> = {
  SPY: 0.15, QQQ: 0.18, IWM: 0.20, DIA: 0.15,
  GLD: 0.16,
  XLB: 0.20, XLC: 0.20, XLE: 0.25, XLF: 0.22, XLK: 0.20,
  XLU: 0.18, XLV: 0.20, XLY: 0.22,
  KO: 0.20, WMT: 0.22, V: 0.22, JPM: 0.25, PGR: 0.28,
  LLY: 0.30, COST: 0.25,
  AAPL: 0.28, MSFT: 0.28, GOOG: 0.30, AMZN: 0.32, META: 0.35,
  INTC: 0.40, BABA: 0.40,
  NFLX: 0.38, CRM: 0.35, CRWD: 0.45, UBER: 0.40,
  SHOP: 0.45, ARM: 0.55, ZM: 0.45, DDOG: 0.50,
  NVDA: 0.50, AMD: 0.55, MU: 0.50, PLTR: 0.60, TSLA: 0.65,
  SNOW: 0.55, SMCI: 0.70,
  COIN: 0.80, MSTR: 0.90, HOOD: 0.75, SQ: 0.60,
  RBLX: 0.65, SOFI: 0.70, RIVN: 0.80, MARA: 0.95, ROKU: 0.70,
};

function normCDF(x: number): number {
  const a = [0.254829592, -0.284496736, 1.421413741, -1.453152027, 1.061405429];
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - ((((a[4] * t + a[3]) * t + a[2]) * t + a[1]) * t + a[0]) * t * Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

function calcATMStrike(price: number): number {
  if (price < 10) return Math.round(price * 2) / 2;
  if (price < 50) return Math.round(price);
  if (price < 100) return Math.round(price / 2.5) * 2.5;
  if (price < 500) return Math.round(price / 5) * 5;
  return Math.round(price / 10) * 10;
}

function findMonthlyExpiry(minDTE = 28): Date {
  const now = new Date();
  let month = now.getMonth(), year = now.getFullYear();
  for (let attempt = 0; attempt < 6; attempt++) {
    const firstDay = new Date(year, month, 1);
    const daysToFirstFriday = (5 - firstDay.getDay() + 7) % 7;
    const thirdFriday = new Date(year, month, 1 + daysToFirstFriday + 14);
    const dte = Math.floor((thirdFriday.getTime() - now.getTime()) / 86400000);
    if (dte >= minDTE) return thirdFriday;
    month++; if (month > 11) { month = 0; year++; }
  }
  return new Date(now.getTime() + 35 * 86400000);
}

function strikeLabel(strike: number): string {
  if (strike >= 1000) return `$${(strike / 1000).toFixed(1)}k`;
  return `$${strike % 1 === 0 ? strike : strike.toFixed(2)}`;
}

interface OptionEstimate {
  contract: string;
  price: number;
  gainPct: number;
}

function calcOptionEstimate(symbol: string, S: number, takeProfit: number): OptionEstimate | null {
  if (S <= 0 || takeProfit <= S) return null;
  const K = calcATMStrike(S);
  const expiry = findMonthlyExpiry();
  const T = Math.max(0.001, (expiry.getTime() - Date.now()) / (365.25 * 86400000));
  const sigma = VOL_MAP[symbol] ?? 0.35;
  const r = 0.045;
  const sqrtT = Math.sqrt(T);

  if (K <= 0) return null;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const Nd1 = normCDF(d1);
  const Nd2 = normCDF(d2);
  const price = S * Nd1 - K * Math.exp(-r * T) * Nd2;
  if (price <= 0.01) return null;

  const deltaGain = Nd1 * (takeProfit - S);
  const gainPct = (deltaGain / price) * 100;

  const expiryLabel = expiry.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
  return {
    contract: `${symbol} ${strikeLabel(K)} CALL (${expiryLabel})`,
    price,
    gainPct,
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtTime(s: string) {
  return format(new Date(s), "h:mm a · d MMM");
}

function timeInTrade(entryTime: string, exitTime?: string | null) {
  const end = exitTime ? new Date(exitTime) : new Date();
  const diffMs = end.getTime() - new Date(entryTime).getTime();
  // Trades under 30 min happened within the same bar — the scan caught
  // the price already past TP/SL before the bar even closed.
  if (diffMs < 30 * 60 * 1000) return "< 1 bar";
  return formatDistanceStrict(new Date(entryTime), end);
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface Signal {
  id: string;
  symbol: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  entryTime: string;
  exitTime?: string | null;
  exitPrice?: number | null;
  status: string;
  pnlPercent?: number | null;
  progressPercent?: number | null;
  currentPrice?: number | null;
  rsiAtEntry: number;
  tier: number;
  tierName: string;
}

// ─── Outcome Badge ────────────────────────────────────────────────────────────

function OutcomeBadge({ signal }: { signal: Signal }) {
  if (signal.status === "won") {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-6 bg-green-950/40 rounded-lg border border-green-900/40 min-w-[150px]">
        <Trophy className="w-8 h-8 text-green-400" />
        <div className="font-mono text-sm font-bold text-green-400 tracking-wide">TARGET HIT</div>
        <div className="text-xs font-mono text-muted-foreground">TIME IN TRADE</div>
        <div className="font-mono text-lg font-bold text-green-300">
          {timeInTrade(signal.entryTime, signal.exitTime)}
        </div>
      </div>
    );
  }
  if (signal.status === "lost") {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-6 bg-red-950/40 rounded-lg border border-red-900/40 min-w-[150px]">
        <AlertTriangle className="w-8 h-8 text-red-400" />
        <div className="font-mono text-sm font-bold text-red-400 tracking-wide">STOP HIT</div>
        <div className="text-xs font-mono text-muted-foreground">TIME IN TRADE</div>
        <div className="font-mono text-lg font-bold text-red-300">
          {timeInTrade(signal.entryTime, signal.exitTime)}
        </div>
      </div>
    );
  }
  if (signal.status === "active") {
    return (
      <div className="flex flex-col items-center gap-2 px-5 py-6 bg-primary/10 rounded-lg border border-primary/30 min-w-[160px]">
        <Zap className="w-8 h-8 text-primary animate-pulse" />
        <div className="font-mono text-sm font-bold text-primary tracking-wide">ACTIVE</div>
        {signal.progressPercent != null && (
          <div className="w-full">
            <div className="flex justify-between text-[10px] font-mono text-muted-foreground mb-1.5">
              <span>ENTRY</span>
              <span>TP</span>
            </div>
            <div className="w-full h-2 bg-primary/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full"
                style={{ width: `${signal.progressPercent}%` }}
              />
            </div>
            <div className="text-center font-mono text-sm font-bold text-primary mt-2">
              {signal.progressPercent.toFixed(0)}% TO TP
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-6 bg-muted/20 rounded-lg border border-border min-w-[150px]">
      <Clock className="w-8 h-8 text-muted-foreground" />
      <div className="font-mono text-sm font-bold text-muted-foreground tracking-wide">PENDING</div>
    </div>
  );
}

// ─── Signal Card ──────────────────────────────────────────────────────────────

function SignalCard({ signal }: { signal: Signal }) {
  const isWon = signal.status === "won";
  const isLost = signal.status === "lost";
  const isActive = signal.status === "active";

  const stockPnl = signal.pnlPercent;
  const currentOrExitPrice = signal.exitPrice ?? signal.currentPrice;

  const borderColor = isWon
    ? "border-l-green-500"
    : isLost
      ? "border-l-red-500"
      : isActive
        ? "border-l-primary"
        : "border-l-muted-foreground/30";

  const optEst = calcOptionEstimate(signal.symbol, signal.entryPrice, signal.takeProfit);

  return (
    <div className={cn(
      "relative flex gap-0 rounded-lg border border-border bg-card overflow-hidden border-l-4 transition-colors hover:bg-accent/20",
      borderColor
    )}>
      {/* Left: Logo + Symbol + meta */}
      <div className="flex flex-col justify-between px-6 py-6 min-w-[190px] border-r border-border/50">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded border border-green-600/50 text-green-400 bg-green-950/30">
              BUY
            </span>
          </div>
          <div className="flex items-center gap-3 mb-2">
            <TickerLogo symbol={signal.symbol} size={48} />
            <Link href={`/tickers/${signal.symbol}`} className="hover:text-primary transition-colors">
              <div className="font-mono text-4xl font-bold leading-none">{signal.symbol}</div>
            </Link>
          </div>
          <div className="text-xs text-muted-foreground font-mono mt-2">
            {fmtTime(signal.entryTime)}
          </div>
        </div>
        <div className="mt-5">
          <TierBadge tier={signal.tier} tierName={signal.tierName} />
        </div>
      </div>

      {/* Center: Asset Signal + Option card */}
      <div className="flex-1 px-6 py-6 space-y-5 min-w-0">

        {/* Asset Signal */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span className="font-mono text-xs text-muted-foreground tracking-widest">ASSET SIGNAL</span>
            {stockPnl != null && (
              <span className={cn(
                "ml-auto font-mono text-2xl font-bold",
                stockPnl > 0 ? "text-green-400" : "text-red-400"
              )}>
                {stockPnl > 0 ? "+" : ""}{stockPnl.toFixed(2)}%
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono">
            <div className="bg-background/50 rounded-lg p-3">
              <div className="text-muted-foreground text-xs mb-1.5">ENTRY PRICE</div>
              <div className="font-bold text-base">${signal.entryPrice.toFixed(2)}</div>
            </div>
            <div className="bg-background/50 rounded-lg p-3">
              <div className="text-muted-foreground text-xs mb-1.5">
                {isActive ? "CURRENT" : "EXIT PRICE"}
              </div>
              <div className={cn(
                "font-bold text-base",
                isWon ? "text-green-400" : isLost ? "text-red-400" : ""
              )}>
                {currentOrExitPrice != null ? `$${currentOrExitPrice.toFixed(2)}` : "—"}
              </div>
            </div>
            <div className="bg-background/50 rounded-lg p-3">
              <div className="text-red-400/70 text-xs mb-1.5">STOP LOSS</div>
              <div className="text-red-400 font-bold text-base">${signal.stopLoss.toFixed(2)}</div>
            </div>
            <div className="bg-background/50 rounded-lg p-3">
              <div className="text-green-400/70 text-xs mb-1.5">TARGET</div>
              <div className="text-green-400 font-bold text-base">${signal.takeProfit.toFixed(2)}</div>
            </div>
          </div>
        </div>

        {/* Option Signal — amber mini-card */}
        {optEst && (
          <div className="bg-amber-500/8 border border-amber-500/25 rounded-lg px-4 py-3">
            <div className="flex items-center gap-2 mb-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
              <span className="font-mono text-[10px] text-amber-400/80 tracking-widest">OPTION SIGNAL · EST. MODEL</span>
            </div>
            <div className="font-mono text-sm font-bold text-amber-200 truncate mb-3">
              {optEst.contract}
            </div>
            <div className="flex items-center gap-6">
              <div>
                <div className="text-[10px] font-mono text-muted-foreground mb-1">EST. ENTRY PRICE</div>
                <div className="font-mono text-xl font-bold text-amber-300">~${optEst.price.toFixed(2)}</div>
                <div className="text-[10px] font-mono text-muted-foreground/50">per contract × 100</div>
              </div>
              {optEst.gainPct > 0 && (
                <div>
                  <div className="text-[10px] font-mono text-muted-foreground mb-1">EST. GAIN AT TP</div>
                  <div className="font-mono text-xl font-bold text-green-400">~+{optEst.gainPct.toFixed(1)}%</div>
                  <div className="text-[10px] font-mono text-muted-foreground/50">if stock hits target</div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right: Outcome */}
      <div className="flex items-center px-4 py-6 shrink-0">
        <OutcomeBadge signal={signal} />
      </div>

      {/* Corner ribbon */}
      {isWon && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[48px] border-r-[48px] border-t-green-500 border-r-transparent" />
      )}
      {isLost && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[48px] border-r-[48px] border-t-red-500 border-r-transparent" />
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type FilterId = "all" | "active" | "won" | "lost";

export default function Signals() {
  const [filter, setFilter] = useState<FilterId>("all");

  const { data: signals, isLoading } = useListSignals(
    filter === "all" ? {} : { status: filter },
    { query: { queryKey: getListSignalsQueryKey(filter === "all" ? {} : { status: filter }), refetchInterval: 30000 } }
  );

  const filters: { id: FilterId; label: string }[] = [
    { id: "all", label: "ALL" },
    { id: "active", label: "ACTIVE" },
    { id: "won", label: "WON" },
    { id: "lost", label: "LOST" },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tighter">SIGNAL_LOG</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">
          {signals?.length ?? "—"} SIGNALS · HISTORICAL & ACTIVE
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <Filter className="w-4 h-4 text-muted-foreground my-auto mr-1 shrink-0" />
        {filters.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "px-5 py-2 rounded-sm font-mono text-sm transition-colors whitespace-nowrap border",
              filter === f.id
                ? "bg-primary/20 border-primary text-primary font-bold"
                : "border-border text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-52 w-full" />)
        ) : signals?.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground font-mono border border-dashed rounded-lg bg-card/50">
            NO SIGNALS FOUND · RUN FORCE SCAN TO DETECT SETUPS
          </div>
        ) : (
          signals?.map(signal => (
            <SignalCard key={signal.id} signal={signal as Signal} />
          ))
        )}
      </div>
    </div>
  );
}
