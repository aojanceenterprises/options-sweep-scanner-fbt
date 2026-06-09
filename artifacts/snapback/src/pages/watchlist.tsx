import { useListTickers, getListTickersQueryKey } from "@workspace/api-client-react";
import type { TickerStatus } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatPrice, formatWinRate } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { StatusIndicator } from "@/components/status-indicator";
import { Search, Zap, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { useTickerLocked, isFreeTicker } from "@/lib/pro-tier";
import { useHasFullAccess, useIsVip } from "@/lib/auth";

type TierFilter = "all" | "signal" | "elite";

function TickerLogo({ symbol, size = 44 }: { symbol: string; size?: number }) {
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

function LockedTickerCard({ symbol }: { symbol: string }) {
  return (
    <div className="relative">
      <Card className="opacity-40 pointer-events-none select-none h-full">
        <CardContent className="p-5 space-y-4">
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-muted/30" />
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-2xl font-mono font-bold blur-sm">{symbol}</h3>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5 blur-sm">PRO TICKER</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border blur-sm">
            <div>
              <div className="h-4 bg-muted/30 rounded" />
              <div className="h-5 bg-muted/20 rounded mt-1" />
            </div>
            <div>
              <div className="h-4 bg-muted/30 rounded" />
              <div className="h-5 bg-muted/20 rounded mt-1" />
            </div>
            <div>
              <div className="h-4 bg-muted/30 rounded" />
              <div className="h-5 bg-muted/20 rounded mt-1" />
            </div>
          </div>
        </CardContent>
      </Card>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg">
        <div className="flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/40 rounded-full px-3 py-1.5">
          <Lock className="w-3 h-3 text-amber-400" />
          <span className="font-mono text-xs font-bold text-amber-400">PRO TICKER</span>
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">{symbol}</span>
      </div>
    </div>
  );
}

function TickerCard({ ticker }: { ticker: TickerStatus }) {
  const isVip = useIsVip();
  const isLittleDipper = ticker.signalStatus === "active" && ticker.signalType === "little";
  const isBigDipper    = ticker.signalStatus === "active" && ticker.signalType === "big";

  // Non-VIP users see Little Dipper signals as "watching" (teaser, not full signal)
  const effectiveStatus    = isLittleDipper && !isVip ? "watching" : ticker.signalStatus;
  const effectiveSignalType = isLittleDipper && !isVip ? null : ticker.signalType;

  return (
    <Link href={`/tickers/${ticker.symbol}`}>
      <Card className={cn(
        "hover:bg-accent/50 cursor-pointer transition-all h-full flex flex-col justify-between",
        ticker.tier >= 5 && "border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.1)]",
        ticker.tier === 4 && "border-primary/30",
        isBigDipper                      && "ring-1 ring-cyan-500/40",
        isLittleDipper && isVip          && "ring-1 ring-violet-500/40",
        isLittleDipper && !isVip         && "ring-1 ring-yellow-500/20",
        !isBigDipper && !isLittleDipper && ticker.signalStatus === "active" && "ring-1 ring-primary/30"
      )}>
        <CardContent className="p-5 space-y-4">
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-3">
              <TickerLogo symbol={ticker.symbol} size={44} />
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-2xl font-mono font-bold">{ticker.symbol}</h3>
                  <TierBadge tier={ticker.tier} tierName={ticker.tierName} />
                </div>
                <div className="text-xs text-muted-foreground truncate max-w-[160px] mt-0.5">{ticker.name}</div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <StatusIndicator status={effectiveStatus} signalType={effectiveSignalType as "big" | "little" | null | undefined} />
              {isLittleDipper && !isVip && (
                <span className="text-[9px] font-mono text-violet-400/70 tracking-wider">VIP SIGNAL</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border">
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground font-mono uppercase">PRICE</span>
              <span className="font-mono text-base font-semibold">{formatPrice(ticker.lastPrice)}</span>
              <span className={cn("font-mono text-sm mt-0.5", ticker.changePercent >= 0 ? "text-green-500" : "text-destructive")}>
                {formatPercent(ticker.changePercent)}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground font-mono uppercase">DIP RSI</span>
              <span className={cn(
                "font-mono text-base font-semibold",
                ticker.rsi < 35 ? "text-cyan-400 font-bold" : ""
              )}>
                {ticker.rsi.toFixed(1)}
              </span>
              {ticker.averageDown && (
                <span className="text-orange-400 text-[10px] font-mono mt-0.5 animate-pulse font-bold">AVG DOWN ↓</span>
              )}
              {!ticker.averageDown && ticker.littleDipForming && !ticker.setupWarning && (
                <span className="text-violet-400 text-[10px] font-mono mt-0.5 animate-pulse">LITTLE DIP ↓</span>
              )}
              {!ticker.averageDown && ticker.setupWarning && (
                <span className="text-yellow-500 text-[10px] font-mono mt-0.5 animate-pulse">BD ZONE ↑</span>
              )}
            </div>
            <div className="flex flex-col text-right">
              <span className="text-[10px] text-muted-foreground font-mono uppercase">WIN RATE</span>
              <span className="font-mono text-base font-semibold">{formatWinRate(ticker.winRate)}</span>
              <span className="text-muted-foreground text-[10px] font-mono mt-0.5">
                {ticker.totalTrades > 0 ? `${ticker.wins}W ${ticker.losses}L` : "NO HISTORY"}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function Watchlist() {
  const { data: tickers, isLoading } = useListTickers({
    query: { refetchInterval: 60000, queryKey: getListTickersQueryKey() }
  });
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const hasFullAccess = useHasFullAccess();
  // useTickerLocked needs the symbol — check at render time per card
  const filteredTickers = tickers?.filter(t => {
    const matchesSearch =
      t.symbol.toLowerCase().includes(search.toLowerCase()) ||
      t.name.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (tierFilter === "signal") return t.signalStatus === "active" || t.signalStatus === "watching";
    if (tierFilter === "elite") return t.tier >= 4;
    return true;
  });

  const eliteCount = tickers?.filter(t => t.tier >= 4).length ?? 0;
  const activeCount = tickers?.filter(t => t.signalStatus === "active").length ?? 0;
  const proCount = tickers?.filter(t => !isFreeTicker(t.symbol)).length ?? 0;
  const lockedCount = !hasFullAccess ? proCount : 0;

  const filterBtns: { key: TierFilter; label: string; count?: number }[] = [
    { key: "all", label: "ALL" },
    { key: "signal", label: "ACTIVE SIGNALS", count: activeCount },
    { key: "elite", label: "PRIME & APEX", count: eliteCount },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row gap-4 justify-between md:items-end">
        <div>
          <h1 className="text-4xl font-mono font-bold tracking-tighter">WATCHLIST</h1>
          <p className="text-muted-foreground font-mono text-sm mt-1">
            {tickers?.length ?? "—"} MONITORED TARGETS
            {lockedCount > 0 && (
              <span className="ml-2 text-amber-400/70">· {lockedCount} PRO TICKERS LOCKED</span>
            )}
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="SEARCH_SYMBOL..."
            className="pl-9 font-mono bg-card text-base h-11"
          />
        </div>
      </div>

      {/* Tier filter pills */}
      <div className="flex gap-2 flex-wrap">
        {filterBtns.map(btn => (
          <button
            key={btn.key}
            onClick={() => setTierFilter(btn.key)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded font-mono text-sm border transition-colors",
              tierFilter === btn.key
                ? "bg-primary/20 border-primary text-primary"
                : "border-border text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground"
            )}
          >
            {btn.key === "elite" && <Zap className="w-3.5 h-3.5" />}
            {btn.label}
            {btn.count !== undefined && (
              <span className={cn(
                "ml-1 px-1.5 py-0.5 rounded text-xs",
                tierFilter === btn.key ? "bg-primary/30" : "bg-muted"
              )}>
                {btn.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {tierFilter === "elite" && eliteCount === 0 && !isLoading && (
        <div className="col-span-full py-12 text-center text-muted-foreground font-mono border border-dashed rounded-lg bg-card/50">
          NO PRIME OR APEX TARGETS FOUND
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {isLoading
          ? Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-36 w-full" />)
          : filteredTickers?.length === 0
          ? (
            <div className="col-span-full py-12 text-center text-muted-foreground font-mono border border-dashed rounded-lg bg-card/50">
              NO TARGETS FOUND
            </div>
          )
          : filteredTickers?.map(ticker =>
            !hasFullAccess && !isFreeTicker(ticker.symbol)
              ? <LockedTickerCard key={ticker.symbol} symbol={ticker.symbol} />
              : <TickerCard key={ticker.symbol} ticker={ticker} />
          )
        }
      </div>
    </div>
  );
}
