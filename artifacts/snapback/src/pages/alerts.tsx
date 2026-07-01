import { useListAlerts, getListAlertsQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, TrendingUp, TrendingDown, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

function TickerLogo({ symbol, size = 44 }: { symbol: string; size?: number }) {
  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}?format=png`}
      alt={symbol}
      width={size}
      height={size}
      className="rounded-full object-contain shrink-0 bg-white/5 p-0.5"
      onError={(e) => {
        e.currentTarget.style.display = "none";
      }}
    />
  );
}

function fmtTime(s: string) {
  return format(new Date(s), "h:mm a · MMM d");
}

function AlertCard({ alert }: { alert: { id: string; kind: string; symbol: string; name?: string | null; changePercent: number; price: number; reason?: string | null; createdAt: string } }) {
  const isUp = alert.changePercent >= 0;
  const isSector = alert.kind === "sector";

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border border-border bg-card p-4 border-l-4",
        isUp ? "border-l-green-500" : "border-l-red-500"
      )}
    >
      <TickerLogo symbol={alert.symbol} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono font-bold text-sm">{alert.symbol}</span>
          {isSector && (
            <span className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-mono uppercase text-primary">
              <Layers className="h-3 w-3" /> Sector
            </span>
          )}
          {alert.name && (
            <span className="text-xs text-muted-foreground truncate">{alert.name}</span>
          )}
          <span
            className={cn(
              "flex items-center gap-1 font-mono text-sm font-bold ml-auto",
              isUp ? "text-green-400" : "text-red-400"
            )}
          >
            {isUp ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {isUp ? "+" : ""}{alert.changePercent.toFixed(2)}%
          </span>
        </div>
        <div className="mt-1 text-xs text-muted-foreground font-mono">
          ${alert.price.toFixed(2)} · {fmtTime(alert.createdAt)}
        </div>
        {alert.reason && (
          <p className="mt-2 text-sm text-foreground/90 leading-snug">{alert.reason}</p>
        )}
      </div>
    </div>
  );
}

export default function Alerts() {
  const { data: alerts, isLoading } = useListAlerts(
    { limit: 100 },
    { query: { queryKey: getListAlertsQueryKey({ limit: 100 }), refetchInterval: 60_000 } }
  );

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl mx-auto">
      <div className="flex items-center gap-2">
        <Bell className="h-5 w-5 text-primary" />
        <h1 className="font-mono text-xl font-bold">Alerts</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        Big moves on your watchlist and sector ETFs, with the real reason behind each one — persists here so you never miss one.
      </p>

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      )}

      {!isLoading && alerts && alerts.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No big moves yet today. Check back after the next scan.
        </div>
      )}

      {!isLoading && alerts && alerts.length > 0 && (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} />
          ))}
        </div>
      )}
    </div>
  );
}
