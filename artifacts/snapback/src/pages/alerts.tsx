import { useState } from "react";
import { useListAlerts, getListAlertsQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, TrendingUp, TrendingDown, Layers, ChevronLeft, ChevronRight, Zap, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

const PAGE_SIZE = 20;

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
  const isEntry = alert.kind === "entry";
  const isWin = alert.kind === "win";

  const borderClass = isEntry
    ? "border-l-primary"
    : isWin || isUp
    ? "border-l-green-500"
    : "border-l-red-500";

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border border-border bg-card p-4 border-l-4",
        borderClass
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
          {isEntry && (
            <span className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-mono uppercase text-primary">
              <Zap className="h-3 w-3" /> New Setup
            </span>
          )}
          {isWin && (
            <span className="flex items-center gap-1 rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-mono uppercase text-green-400">
              <CheckCircle2 className="h-3 w-3" /> Hit Target
            </span>
          )}
          {alert.name && (
            <span className="text-xs text-muted-foreground truncate">{alert.name}</span>
          )}
          {!isEntry && (
            <span
              className={cn(
                "flex items-center gap-1 font-mono text-sm font-bold ml-auto",
                isUp ? "text-green-400" : "text-red-400"
              )}
            >
              {isUp ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {isUp ? "+" : ""}{alert.changePercent.toFixed(2)}%
            </span>
          )}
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

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  // Keep the page-number row compact: current page, one neighbor on each side,
  // and the first/last page, with "…" gaps in between.
  const pages = new Set<number>([1, totalPages, page, page - 1, page + 1]);
  const nums = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  return (
    <div className="flex items-center justify-center gap-1 pt-2">
      <button
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground disabled:opacity-30 hover:bg-muted"
        aria-label="Previous page"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && n - nums[i - 1] > 1 && (
            <span className="px-1 text-xs text-muted-foreground">…</span>
          )}
          <button
            onClick={() => onChange(n)}
            className={cn(
              "flex h-8 min-w-8 items-center justify-center rounded-md px-2 font-mono text-xs",
              n === page
                ? "bg-primary text-primary-foreground font-bold"
                : "border border-border text-muted-foreground hover:bg-muted"
            )}
          >
            {n}
          </button>
        </span>
      ))}

      <button
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground disabled:opacity-30 hover:bg-muted"
        aria-label="Next page"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function Alerts() {
  const [page, setPage] = useState(1);
  const offset = (page - 1) * PAGE_SIZE;

  const { data, isLoading, isPlaceholderData } = useListAlerts(
    { limit: PAGE_SIZE, offset },
    {
      query: {
        queryKey: getListAlertsQueryKey({ limit: PAGE_SIZE, offset }),
        // Only the first page auto-refreshes with new alerts — once you page
        // forward to look at history, the list holds still under you.
        refetchInterval: page === 1 ? 60_000 : false,
        placeholderData: (prev) => prev,
      },
    }
  );

  const alerts = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl mx-auto">
      <div className="flex items-center gap-2">
        <Bell className="h-5 w-5 text-primary" />
        <h1 className="font-mono text-xl font-bold">Alerts</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        Big moves on your watchlist and sector ETFs, new setups firing, and take-profit hits — persists here so you never miss one.
        {" "}New alerts land at the top of page 1, so paging forward gives you a stable view of older ones.
      </p>

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      )}

      {!isLoading && alerts.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No big moves yet today. Check back after the next scan.
        </div>
      )}

      {!isLoading && alerts.length > 0 && (
        <div className={cn("space-y-3", isPlaceholderData && "opacity-60")}>
          {alerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} />
          ))}
        </div>
      )}

      {!isLoading && total > 0 && (
        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      )}
    </div>
  );
}
