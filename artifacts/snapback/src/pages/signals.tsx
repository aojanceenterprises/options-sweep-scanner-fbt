import { useState } from "react";
import { useListSignals, getListSignalsQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TierBadge } from "@/components/tier-badge";
import { Link } from "wouter";
import { Trophy, AlertTriangle, Zap, Clock, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import { format, formatDistanceStrict } from "date-fns";

function TickerLogo({ symbol, size = 48 }: { symbol: string; size?: number }) {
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

function calcATMStrike(price: number): number {
  if (price < 10) return Math.round(price * 2) / 2;
  if (price < 50) return Math.round(price);
  if (price < 100) return Math.round(price / 2.5) * 2.5;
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

function contractLabel(symbol: string, entryPrice: number): string {
  const strike = calcATMStrike(entryPrice);
  const expiry = findMonthlyExpiry();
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
      <div className="flex flex-col items-center gap-2 px-6 py-5 bg-green-950/40 rounded-lg border border-green-900/40 min-w-[130px]">
        <Trophy className="w-7 h-7 text-green-400" />
        <div className="font-mono text-sm font-bold text-green-400 tracking-wide">TARGET HIT</div>
        <div className="text-[11px] font-mono text-muted-foreground">TIME IN TRADE</div>
        <div className="font-mono text-base font-bold text-green-300">
          {timeInTrade(signal.entryTime, signal.exitTime)}
        </div>
      </div>
    );
  }
  if (signal.status === "lost") {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-5 bg-red-950/40 rounded-lg border border-red-900/40 min-w-[130px]">
        <AlertTriangle className="w-7 h-7 text-red-400" />
        <div className="font-mono text-sm font-bold text-red-400 tracking-wide">STOP HIT</div>
        <div className="text-[11px] font-mono text-muted-foreground">TIME IN TRADE</div>
        <div className="font-mono text-base font-bold text-red-300">
          {timeInTrade(signal.entryTime, signal.exitTime)}
        </div>
      </div>
    );
  }
  if (signal.status === "active") {
    return (
      <div className="flex flex-col items-center gap-2 px-5 py-5 bg-primary/10 rounded-lg border border-primary/30 min-w-[140px]">
        <Zap className="w-7 h-7 text-primary animate-pulse" />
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
            <div className="text-center font-mono text-sm font-bold text-primary mt-1.5">
              {signal.progressPercent.toFixed(0)}% TO TP
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-5 bg-muted/20 rounded-lg border border-border min-w-[130px]">
      <Clock className="w-7 h-7 text-muted-foreground" />
      <div className="font-mono text-sm font-bold text-muted-foreground tracking-wide">PENDING</div>
    </div>
  );
}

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

  return (
    <div className={cn(
      "relative flex gap-0 rounded-lg border border-border bg-card overflow-hidden border-l-4 transition-colors hover:bg-accent/20",
      borderColor
    )}>
      {/* Left: Logo + Symbol + meta */}
      <div className="flex flex-col justify-between px-5 py-5 min-w-[150px] border-r border-border/50">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded border border-green-600/50 text-green-400 bg-green-950/30">
              BUY
            </span>
          </div>
          <div className="flex items-center gap-2.5 mb-1">
            <TickerLogo symbol={signal.symbol} size={36} />
            <Link href={`/tickers/${signal.symbol}`} className="hover:text-primary transition-colors">
              <div className="font-mono text-3xl font-bold leading-none">{signal.symbol}</div>
            </Link>
          </div>
          <div className="text-[11px] text-muted-foreground font-mono mt-1.5">
            {fmtTime(signal.entryTime)}
          </div>
        </div>
        <div className="mt-4">
          <TierBadge tier={signal.tier} tierName={signal.tierName} />
          <div className="text-[11px] text-muted-foreground font-mono mt-2">
            RSI {signal.rsiAtEntry.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Center: Asset Signal + Option hint */}
      <div className="flex-1 px-5 py-5 space-y-4">
        {/* Asset Signal */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span className="font-mono text-[11px] text-muted-foreground tracking-widest">ASSET SIGNAL</span>
            {stockPnl != null && (
              <span className={cn(
                "ml-auto font-mono text-xl font-bold",
                stockPnl > 0 ? "text-green-400" : "text-red-400"
              )}>
                {stockPnl > 0 ? "+" : ""}{stockPnl.toFixed(2)}%
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 font-mono">
            <div className="bg-background/50 rounded p-2.5">
              <div className="text-muted-foreground text-[10px] mb-1">ENTRY PRICE</div>
              <div className="font-bold text-sm">${signal.entryPrice.toFixed(2)}</div>
            </div>
            <div className="bg-background/50 rounded p-2.5">
              <div className="text-muted-foreground text-[10px] mb-1">
                {isActive ? "CURRENT" : "EXIT PRICE"}
              </div>
              <div className={cn(
                "font-bold text-sm",
                isWon ? "text-green-400" : isLost ? "text-red-400" : ""
              )}>
                {currentOrExitPrice != null ? `$${currentOrExitPrice.toFixed(2)}` : "—"}
              </div>
            </div>
            <div className="bg-background/50 rounded p-2.5">
              <div className="text-red-400/70 text-[10px] mb-1">STOP LOSS</div>
              <div className="text-red-400 font-bold text-sm">${signal.stopLoss.toFixed(2)}</div>
            </div>
            <div className="bg-background/50 rounded p-2.5">
              <div className="text-green-400/70 text-[10px] mb-1">TARGET</div>
              <div className="text-green-400 font-bold text-sm">${signal.takeProfit.toFixed(2)}</div>
            </div>
          </div>
        </div>

        {/* Option hint — compact, no gain % */}
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
          <span className="font-mono text-[10px] text-muted-foreground tracking-widest shrink-0">OPTION</span>
          <span className="font-mono text-sm text-amber-300/80 truncate">
            {contractLabel(signal.symbol, signal.entryPrice)}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground/50 shrink-0">ATM CALL · ~30 DTE</span>
        </div>
      </div>

      {/* Right: Outcome */}
      <div className="flex items-center px-4 py-5 shrink-0">
        <OutcomeBadge signal={signal} />
      </div>

      {/* Corner ribbon */}
      {isWon && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[44px] border-r-[44px] border-t-green-500 border-r-transparent" />
      )}
      {isLost && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[44px] border-r-[44px] border-t-red-500 border-r-transparent" />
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
          Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-40 w-full" />)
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
