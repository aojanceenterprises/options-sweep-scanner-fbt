import { useState } from "react";
import { useListSignals, getListSignalsQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TierBadge } from "@/components/tier-badge";
import { Link } from "wouter";
import { Trophy, AlertTriangle, Zap, Clock, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import { format, formatDistanceStrict } from "date-fns";

// ---------------------------------------------------------------------------
// Per-ticker volatility assumptions (mirrors backend options.ts)
// ---------------------------------------------------------------------------
const VOL_MAP: Record<string, number> = {
  SPY: 0.15, QQQ: 0.18, IWM: 0.20, DIA: 0.15, GLD: 0.16,
  XLB: 0.20, XLC: 0.20, XLD: 0.20, XLE: 0.25, XLF: 0.22,
  XLK: 0.20, XLU: 0.18, XLV: 0.20, XLY: 0.22,
  KO: 0.20, WMT: 0.22, V: 0.22, JPM: 0.25, PGR: 0.28,
  LLY: 0.30, COST: 0.25,
  AAPL: 0.28, MSFT: 0.28, GOOG: 0.30, AMZN: 0.32, META: 0.35,
  INTC: 0.40, BABA: 0.40,
  NFLX: 0.38, CRM: 0.35, CRWD: 0.45, UBER: 0.40, SHOP: 0.45,
  ARM: 0.55, ZM: 0.45, DDOG: 0.50,
  NVDA: 0.50, AMD: 0.55, MU: 0.50, PLTR: 0.60, TSLA: 0.65,
  SNOW: 0.55, SMCI: 0.70,
  COIN: 0.80, MSTR: 0.90, HOOD: 0.75, SQ: 0.60,
  RBLX: 0.65, SOFI: 0.70, RIVN: 0.80, MARA: 0.95, ROKU: 0.70,
};

function normCDF(x: number): number {
  const a1=0.254829592, a2=-0.284496736, a3=1.421413741, a4=-1.453152027, a5=1.061405429, p=0.3275911;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + p * ax);
  const y = 1 - (((((a5*t+a4)*t+a3)*t+a2)*t+a1)*t) * Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function calcATMStrike(price: number): number {
  if (price < 10) return Math.round(price * 2) / 2;
  if (price < 50) return Math.round(price);
  if (price < 100) return Math.round(price / 2.5) * 2.5;
  if (price < 200) return Math.round(price / 5) * 5;
  if (price < 500) return Math.round(price / 5) * 5;
  return Math.round(price / 10) * 10;
}

function findMonthlyExpiry(): Date {
  const now = new Date();
  let month = now.getMonth(), year = now.getFullYear();
  for (let attempt = 0; attempt < 6; attempt++) {
    const firstDay = new Date(year, month, 1);
    const daysToFirstFriday = (5 - firstDay.getDay() + 7) % 7;
    const thirdFriday = new Date(year, month, 1 + daysToFirstFriday + 14);
    const dte = Math.floor((thirdFriday.getTime() - now.getTime()) / 86400000);
    if (dte >= 28) return thirdFriday;
    month++; if (month > 11) { month = 0; year++; }
  }
  return new Date(now.getTime() + 35 * 86400000);
}

function calcOptionEstimate(symbol: string, entryPrice: number, takeProfit: number) {
  const K = calcATMStrike(entryPrice);
  const expiry = findMonthlyExpiry();
  const T = (expiry.getTime() - Date.now()) / (365.25 * 24 * 60 * 60 * 1000);
  const r = 0.045;
  const sigma = VOL_MAP[symbol] ?? 0.35;

  if (T <= 0 || entryPrice <= 0) return { estimatedOptionGainPct: null, strike: K, expiry };

  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(entryPrice / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const Nd1 = normCDF(d1), Nd2 = normCDF(d2), nd1 = normPDF(d1);

  const premium = entryPrice * Nd1 - K * Math.exp(-r * T) * Nd2;
  const delta = Nd1;
  const thetaPerDay = (-(entryPrice * nd1 * sigma) / (2 * sqrtT) - r * K * Math.exp(-r * T) * Nd2) / 365;

  if (premium <= 0) return { estimatedOptionGainPct: null, strike: K, expiry };

  const HOLD_DAYS = 2;
  const deltaGain = delta * (takeProfit - entryPrice);
  const thetaDrag = Math.abs(thetaPerDay) * HOLD_DAYS;
  const estimatedOptionGainPct = parseFloat(((deltaGain - thetaDrag) / premium * 100).toFixed(1));

  return { estimatedOptionGainPct, strike: K, expiry };
}

function contractLabel(symbol: string, strike: number, expiry: Date): string {
  const label = expiry.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
  const strikeStr = strike >= 1000
    ? `$${(strike / 1000).toFixed(1)}k`
    : `$${strike % 1 === 0 ? strike : strike.toFixed(2)}`;
  return `${symbol} ${strikeStr} CALL (${label})`;
}

function fmtTime(s: string) {
  return format(new Date(s), "h:mm a · d MMM");
}

function timeInTrade(entryTime: string, exitTime?: string | null) {
  const end = exitTime ? new Date(exitTime) : new Date();
  return formatDistanceStrict(new Date(entryTime), end);
}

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

function OutcomeBadge({ signal }: { signal: Signal }) {
  if (signal.status === "won") {
    return (
      <div className="flex flex-col items-center gap-1 px-5 py-4 bg-green-950/40 rounded-lg border border-green-900/40 min-w-[110px]">
        <Trophy className="w-6 h-6 text-green-400" />
        <div className="font-mono text-xs font-bold text-green-400 tracking-wide">TARGET HIT</div>
        <div className="text-[10px] font-mono text-muted-foreground">TIME IN TRADE</div>
        <div className="font-mono text-sm font-bold text-green-300">
          {timeInTrade(signal.entryTime, signal.exitTime)}
        </div>
      </div>
    );
  }
  if (signal.status === "lost") {
    return (
      <div className="flex flex-col items-center gap-1 px-5 py-4 bg-red-950/40 rounded-lg border border-red-900/40 min-w-[110px]">
        <AlertTriangle className="w-6 h-6 text-red-400" />
        <div className="font-mono text-xs font-bold text-red-400 tracking-wide">STOP HIT</div>
        <div className="text-[10px] font-mono text-muted-foreground">TIME IN TRADE</div>
        <div className="font-mono text-sm font-bold text-red-300">
          {timeInTrade(signal.entryTime, signal.exitTime)}
        </div>
      </div>
    );
  }
  if (signal.status === "active") {
    return (
      <div className="flex flex-col items-center gap-1 px-5 py-4 bg-primary/10 rounded-lg border border-primary/30 min-w-[110px]">
        <Zap className="w-6 h-6 text-primary animate-pulse" />
        <div className="font-mono text-xs font-bold text-primary tracking-wide">ACTIVE</div>
        {signal.progressPercent != null && (
          <>
            <div className="text-[10px] font-mono text-muted-foreground">TO TARGET</div>
            <div className="font-mono text-sm font-bold text-primary">
              {signal.progressPercent.toFixed(0)}%
            </div>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1 px-5 py-4 bg-muted/20 rounded-lg border border-border min-w-[110px]">
      <Clock className="w-6 h-6 text-muted-foreground" />
      <div className="font-mono text-xs font-bold text-muted-foreground tracking-wide">PENDING</div>
    </div>
  );
}

function SignalCard({ signal }: { signal: Signal }) {
  const isWon = signal.status === "won";
  const isLost = signal.status === "lost";
  const isActive = signal.status === "active";

  const stockPnl = signal.pnlPercent;
  const currentOrExitPrice = signal.exitPrice ?? signal.currentPrice;

  const { estimatedOptionGainPct, strike, expiry } = calcOptionEstimate(
    signal.symbol,
    signal.entryPrice,
    signal.takeProfit
  );

  const borderColor = isWon
    ? "border-l-green-500"
    : isLost
      ? "border-l-red-500"
      : isActive
        ? "border-l-primary"
        : "border-l-muted-foreground/30";

  return (
    <div className={cn(
      "relative flex gap-0 rounded-lg border border-border bg-card overflow-hidden border-l-4 transition-colors hover:bg-accent/20",
      borderColor
    )}>
      {/* Left: Symbol + meta */}
      <div className="flex flex-col justify-between px-5 py-4 min-w-[130px] border-r border-border/50">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={cn(
              "font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border",
              "border-green-600/50 text-green-400 bg-green-950/30"
            )}>BUY</span>
          </div>
          <Link href={`/tickers/${signal.symbol}`} className="hover:text-primary transition-colors">
            <div className="font-mono text-2xl font-bold leading-none">{signal.symbol}</div>
          </Link>
          <div className="text-[10px] text-muted-foreground font-mono mt-1">
            {fmtTime(signal.entryTime)}
          </div>
        </div>
        <div className="mt-3">
          <TierBadge tier={signal.tier} tierName={signal.tierName} />
          <div className="text-[10px] text-muted-foreground font-mono mt-1.5">
            RSI {signal.rsiAtEntry.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Center: Signals */}
      <div className="flex-1 px-4 py-4 space-y-3">
        {/* Asset Signal */}
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span className="font-mono text-[10px] text-muted-foreground tracking-widest">ASSET SIGNAL</span>
            {stockPnl != null && (
              <span className={cn(
                "ml-auto font-mono text-lg font-bold",
                stockPnl > 0 ? "text-green-400" : "text-red-400"
              )}>
                {stockPnl > 0 ? "+" : ""}{stockPnl.toFixed(2)}%
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-mono">
            <div className="bg-background/50 rounded p-2">
              <div className="text-muted-foreground text-[9px] mb-0.5">ENTRY PRICE</div>
              <div className="font-bold">${signal.entryPrice.toFixed(2)}</div>
            </div>
            <div className="bg-background/50 rounded p-2">
              <div className="text-muted-foreground text-[9px] mb-0.5">
                {isActive ? "CURRENT" : "EXIT PRICE"}
              </div>
              <div className={cn(
                "font-bold",
                isWon ? "text-green-400" : isLost ? "text-red-400" : ""
              )}>
                {currentOrExitPrice != null ? `$${currentOrExitPrice.toFixed(2)}` : "—"}
              </div>
            </div>
            <div className="bg-background/50 rounded p-2">
              <div className="text-red-400/70 text-[9px] mb-0.5">STOP LOSS</div>
              <div className="text-red-400 font-bold">${signal.stopLoss.toFixed(2)}</div>
            </div>
            <div className="bg-background/50 rounded p-2">
              <div className="text-green-400/70 text-[9px] mb-0.5">TARGET</div>
              <div className="text-green-400 font-bold">${signal.takeProfit.toFixed(2)}</div>
            </div>
          </div>
        </div>

        {/* Option Signal */}
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span className="font-mono text-[10px] text-muted-foreground tracking-widest">OPTION SIGNAL</span>
            {estimatedOptionGainPct != null && (
              <span className="ml-auto font-mono text-lg font-bold text-green-400">
                ~+{estimatedOptionGainPct.toFixed(0)}%
              </span>
            )}
          </div>
          <div className="bg-background/50 rounded p-2 font-mono">
            <div className="text-sm font-bold text-amber-300/90">
              {contractLabel(signal.symbol, strike, expiry)}
            </div>
            <div className="text-[9px] text-muted-foreground/60 mt-0.5">
              ATM CALL · ~30 DTE · Black-Scholes est. (delta − theta)
            </div>
          </div>
        </div>
      </div>

      {/* Right: Outcome */}
      <div className="flex items-center px-4 py-4 shrink-0">
        <OutcomeBadge signal={signal} />
      </div>

      {/* Won corner ribbon */}
      {isWon && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[40px] border-r-[40px] border-t-green-500 border-r-transparent" />
      )}
      {isLost && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[40px] border-r-[40px] border-t-red-500 border-r-transparent" />
      )}
    </div>
  );
}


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
      <div className="flex flex-col md:flex-row gap-4 justify-between md:items-end">
        <div>
          <h1 className="text-3xl font-mono font-bold tracking-tighter">SIGNAL_LOG</h1>
          <p className="text-muted-foreground font-mono text-sm mt-1">
            {signals?.length ?? "—"} SIGNALS · HISTORICAL & ACTIVE
          </p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <Filter className="w-4 h-4 text-muted-foreground my-auto mr-1 shrink-0" />
        {filters.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "px-4 py-1.5 rounded-sm font-mono text-sm transition-colors whitespace-nowrap border",
              filter === f.id
                ? "bg-primary/20 border-primary text-primary font-bold"
                : "border-border text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-36 w-full" />)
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
