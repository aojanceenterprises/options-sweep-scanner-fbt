import { useState } from "react";
import { useListSignals } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatPrice, formatDate } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { Link } from "wouter";
import { Target, CheckCircle2, XCircle, Clock, Filter } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Signals() {
  const [filter, setFilter] = useState<"all" | "active" | "won" | "lost" | "pending">("all");
  
  const { data: signals, isLoading } = useListSignals(
    filter === "all" ? {} : { status: filter }
  );

  const filters = [
    { id: "all", label: "ALL" },
    { id: "active", label: "ACTIVE" },
    { id: "pending", label: "PENDING" },
    { id: "won", label: "WON" },
    { id: "lost", label: "LOST" },
  ] as const;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row gap-4 justify-between md:items-end">
        <div>
          <h1 className="text-3xl font-mono font-bold tracking-tighter">SIGNAL_LOG</h1>
          <p className="text-muted-foreground font-mono text-sm mt-1">HISTORICAL & ACTIVE TRADE SIGNALS</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2">
        <Filter className="w-4 h-4 text-muted-foreground my-auto mr-2" />
        {filters.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "px-4 py-1.5 rounded-sm font-mono text-sm transition-colors whitespace-nowrap",
              filter === f.id 
                ? "bg-primary text-primary-foreground font-bold" 
                : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {isLoading ? (
          Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)
        ) : signals?.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground font-mono border border-dashed rounded-lg bg-card/50">
            NO SIGNALS FOUND
          </div>
        ) : (
          signals?.map(signal => (
            <Card key={signal.id} className="overflow-hidden">
              <CardContent className="p-0">
                <div className="flex flex-col md:flex-row items-center">
                  {/* Status Strip */}
                  <div className={cn(
                    "w-full md:w-2 h-2 md:h-20 shrink-0",
                    signal.status === "active" ? "bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]" :
                    signal.status === "won" ? "bg-blue-500" :
                    signal.status === "lost" ? "bg-destructive" :
                    "bg-yellow-500"
                  )} />
                  
                  <div className="p-4 flex-1 grid grid-cols-2 md:grid-cols-5 gap-4 items-center w-full">
                    {/* Ticker & Tier */}
                    <div className="col-span-2 md:col-span-1">
                      <Link href={`/tickers/${signal.symbol}`} className="hover:underline flex items-center gap-2">
                        <span className="font-mono text-xl font-bold">{signal.symbol}</span>
                      </Link>
                      <div className="mt-1">
                        <TierBadge tier={signal.tier} tierName={signal.tierName} />
                      </div>
                    </div>

                    {/* Entry Details */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono text-muted-foreground">ENTRY_PRICE</div>
                      <div className="font-mono text-sm font-medium">{formatPrice(signal.entryPrice)}</div>
                      <div className="text-[10px] font-mono text-muted-foreground">{formatDate(signal.entryTime)}</div>
                    </div>

                    {/* Targets */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono text-muted-foreground">TARGETS</div>
                      <div className="font-mono text-xs text-green-500">TP: {formatPrice(signal.takeProfit)}</div>
                      <div className="font-mono text-xs text-destructive">SL: {formatPrice(signal.stopLoss)}</div>
                    </div>

                    {/* Status & Exit */}
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono text-muted-foreground">STATUS</div>
                      <div className="flex items-center gap-1.5 font-mono text-sm uppercase">
                        {signal.status === "active" && <><Target className="w-3 h-3 text-green-500" /> ACTIVE</>}
                        {signal.status === "won" && <><CheckCircle2 className="w-3 h-3 text-blue-500" /> WON</>}
                        {signal.status === "lost" && <><XCircle className="w-3 h-3 text-destructive" /> LOST</>}
                        {signal.status === "pending" && <><Clock className="w-3 h-3 text-yellow-500" /> PENDING</>}
                      </div>
                      {signal.exitPrice && (
                        <div className="font-mono text-xs text-muted-foreground mt-0.5">
                          @ {formatPrice(signal.exitPrice)}
                        </div>
                      )}
                    </div>

                    {/* PnL */}
                    <div className="text-right space-y-1 col-span-2 md:col-span-1">
                      <div className="text-[10px] font-mono text-muted-foreground">RESULT</div>
                      {signal.pnlPercent != null ? (
                        <div className={cn(
                          "font-mono text-lg font-bold",
                          signal.pnlPercent > 0 ? "text-green-500" : "text-destructive"
                        )}>
                          {formatPercent(signal.pnlPercent)}
                        </div>
                      ) : signal.progressPercent != null ? (
                        <div className="font-mono text-sm text-primary">
                          {signal.progressPercent.toFixed(1)}% TO TP
                        </div>
                      ) : (
                        <div className="font-mono text-sm text-muted-foreground">—</div>
                      )}
                    </div>

                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}