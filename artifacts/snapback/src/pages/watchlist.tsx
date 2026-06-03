import { useListTickers } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatPrice, formatWinRate } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { StatusIndicator } from "@/components/status-indicator";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Link } from "wouter";

export default function Watchlist() {
  const { data: tickers, isLoading } = useListTickers({
    query: { refetchInterval: 60000 }
  });
  const [search, setSearch] = useState("");

  const filteredTickers = tickers?.filter(t => 
    t.symbol.toLowerCase().includes(search.toLowerCase()) || 
    t.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row gap-4 justify-between md:items-end">
        <div>
          <h1 className="text-3xl font-mono font-bold tracking-tighter">WATCHLIST</h1>
          <p className="text-muted-foreground font-mono text-sm mt-1">ALL MONITORED TARGETS</p>
        </div>
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="SEARCH_SYMBOL..."
            className="pl-9 font-mono bg-card"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {isLoading ? (
          Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)
        ) : filteredTickers?.length === 0 ? (
          <div className="col-span-full py-12 text-center text-muted-foreground font-mono border border-dashed rounded-lg bg-card/50">
            NO TARGETS FOUND
          </div>
        ) : (
          filteredTickers?.map(ticker => (
            <Link key={ticker.symbol} href={`/tickers/${ticker.symbol}`}>
              <Card className="hover:bg-accent/50 cursor-pointer transition-colors h-full flex flex-col justify-between">
                <CardContent className="p-5 space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="text-xl font-mono font-bold">{ticker.symbol}</h3>
                        <TierBadge tier={ticker.tier} tierName={ticker.tierName} />
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-[200px] mt-1">{ticker.name}</div>
                    </div>
                    <StatusIndicator status={ticker.signalStatus} />
                  </div>
                  
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-muted-foreground font-mono uppercase">PRICE</span>
                      <span className="font-mono text-sm">{formatPrice(ticker.lastPrice)}</span>
                      <span className={cn("font-mono text-xs mt-0.5", ticker.changePercent >= 0 ? "text-green-500" : "text-destructive")}>
                        {formatPercent(ticker.changePercent)}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[10px] text-muted-foreground font-mono uppercase">RSI</span>
                      <span className={cn("font-mono text-sm", ticker.rsi < 30 ? "text-primary font-bold" : "")}>
                        {ticker.rsi.toFixed(1)}
                      </span>
                      {ticker.setupWarning && (
                        <span className="text-yellow-500 text-[10px] font-mono mt-0.5 animate-pulse">OVERSOLD</span>
                      )}
                    </div>
                    <div className="flex flex-col text-right">
                      <span className="text-[10px] text-muted-foreground font-mono uppercase">WIN RATE</span>
                      <span className="font-mono text-sm">{formatWinRate(ticker.winRate)}</span>
                      <span className="text-muted-foreground text-[10px] font-mono mt-0.5">
                        {ticker.wins}W {ticker.losses}L
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

// Needed local cn since utils import missing it here
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}