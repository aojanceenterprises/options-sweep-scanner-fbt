import { useState } from "react";
import { useListSignals, getListSignalsQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TierBadge } from "@/components/tier-badge";
import { Link } from "wouter";
import { Trophy, AlertTriangle, Zap, Clock, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import { format, formatDistanceStrict } from "date-fns";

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

  // Calculate estimated option gain using same math as backend
  const stockMove = signal.takeProfit - signal.entryPrice;
  const estimatedPremium = signal.entryPrice * 0.03;
  const estimatedOptionGainPct = estimatedPremium > 0
    ? ((0.5 * stockMove) / estimatedPremium * 100)
    : null;

  const strike = (() => {
    const p = signal.entryPrice;
    if (p < 10) return Math.round(p * 2) / 2;
    if (p < 50) return Math.round(p);
    if (p < 100) return Math.round(p / 2.5) * 2.5;
    if (p < 200) return Math.round(p / 5) * 5;
    if (p < 500) return Math.round(p / 5) * 5;
    return Math.round(p / 10) * 10;
  })();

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
              {symbol_to_contract(signal.symbol, strike)}
            </div>
            <div className="text-[9px] text-muted-foreground/60 mt-0.5">
              ATM CALL · ~30 DTE · est. gain via delta model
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

function symbol_to_contract(symbol: string, strike: number): string {
  // Find next monthly expiry
  const now = new Date();
  let month = now.getMonth();
  let year = now.getFullYear();
  for (let attempt = 0; attempt < 6; attempt++) {
    const firstDay = new Date(year, month, 1);
    const daysToFirstFriday = (5 - firstDay.getDay() + 7) % 7;
    const thirdFriday = new Date(year, month, 1 + daysToFirstFriday + 14);
    const dte = Math.floor((thirdFriday.getTime() - now.getTime()) / 86400000);
    if (dte >= 28) {
      const label = thirdFriday.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
      const strikeStr = strike >= 1000
        ? `$${(strike / 1000).toFixed(1)}k`
        : `$${strike % 1 === 0 ? strike : strike.toFixed(2)}`;
      return `${symbol} ${strikeStr} CALL (${label})`;
    }
    month++;
    if (month > 11) { month = 0; year++; }
  }
  return `${symbol} $${strike} CALL`;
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
