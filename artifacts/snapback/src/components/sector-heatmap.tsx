import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface SectorData {
  symbol: string;
  name: string;
  rsi: number;
  changePct: number;
  pullbackPct: number;
  currentPrice: number;
  inUptrend: boolean;
  dipScore: number;
  nearOversold: boolean;
  inDipZone: boolean;
  oversoldLevel: number;
}

interface SectorOverviewResponse {
  sectors: SectorData[];
  updatedAt: string;
}

function useSectorOverview() {
  return useQuery<SectorOverviewResponse>({
    queryKey: ["sector-overview"],
    queryFn: async () => {
      const res = await fetch("/api/snapback/sector-overview");
      if (!res.ok) throw new Error("Failed to fetch sector overview");
      return res.json();
    },
    refetchInterval: 5 * 60 * 1000,
    staleTime: 3 * 60 * 1000,
  });
}

// ─── Color logic ──────────────────────────────────────────────────────────────
// dipScore 0 = fully extended (no setup) → grey/dark
// dipScore 40–60 = approaching → yellow
// dipScore 60–80 = primed → green
// dipScore 80+ = deep dip → cyan

function dipColors(score: number, inDipZone: boolean, nearOversold: boolean) {
  if (inDipZone) return {
    border: "border-cyan-500/60",
    bg: "bg-cyan-950/40",
    rsiColor: "text-cyan-400",
    badge: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
    badgeText: "DIP ZONE",
    glow: "shadow-[0_0_12px_rgba(6,182,212,0.25)]",
  };
  if (nearOversold) return {
    border: "border-green-500/50",
    bg: "bg-green-950/25",
    rsiColor: "text-green-400",
    badge: "bg-green-500/20 text-green-300 border-green-500/40",
    badgeText: "PRIMED",
    glow: "shadow-[0_0_8px_rgba(34,197,94,0.15)]",
  };
  if (score > 25) return {
    border: "border-yellow-500/30",
    bg: "bg-yellow-950/10",
    rsiColor: "text-yellow-400",
    badge: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    badgeText: "WATCH",
    glow: "",
  };
  return {
    border: "border-border/40",
    bg: "bg-card/50",
    rsiColor: "text-muted-foreground",
    badge: "bg-muted/30 text-muted-foreground border-border/30",
    badgeText: "EXTENDED",
    glow: "",
  };
}

// ─── Single sector tile ───────────────────────────────────────────────────────

function SectorTile({ s }: { s: SectorData }) {
  const colors = dipColors(s.dipScore, s.inDipZone, s.nearOversold);
  const changePositive = s.changePct >= 0;

  return (
    <div className={cn(
      "rounded-lg border p-3 flex flex-col gap-1.5 transition-all",
      colors.border, colors.bg, colors.glow,
    )}>
      {/* Symbol + trend */}
      <div className="flex items-center justify-between gap-1">
        <div>
          <div className="font-mono font-black text-sm tracking-tight">{s.symbol}</div>
          <div className="font-mono text-[10px] text-muted-foreground leading-tight">{s.name}</div>
        </div>
        <div className="flex flex-col items-end gap-1">
          {/* Badge */}
          <span className={cn(
            "font-mono text-[9px] font-bold px-1.5 py-0.5 rounded border tracking-widest",
            colors.badge,
          )}>
            {colors.badgeText}
          </span>
          {/* Trend */}
          {s.inUptrend
            ? <TrendingUp className="w-3 h-3 text-green-500/60" />
            : <TrendingDown className="w-3 h-3 text-red-500/60" />
          }
        </div>
      </div>

      {/* RSI */}
      <div className="flex items-baseline gap-1">
        <span className="font-mono text-[10px] text-muted-foreground">RSI</span>
        <span className={cn("font-mono font-bold text-lg leading-none", colors.rsiColor)}>
          {s.rsi.toFixed(0)}
        </span>
      </div>

      {/* 5d change + pullback */}
      <div className="flex justify-between font-mono text-[10px] text-muted-foreground">
        <span className={changePositive ? "text-green-400" : "text-red-400"}>
          {changePositive ? "+" : ""}{s.changePct.toFixed(1)}% 5d
        </span>
        {s.pullbackPct > 0.1 && (
          <span className="text-muted-foreground/70">−{s.pullbackPct.toFixed(1)}% dip</span>
        )}
      </div>

      {/* Dip score bar */}
      <div className="h-1 w-full rounded-full bg-muted/30 overflow-hidden mt-0.5">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            s.inDipZone ? "bg-cyan-400" :
            s.nearOversold ? "bg-green-400" :
            s.dipScore > 25 ? "bg-yellow-400" : "bg-muted-foreground/30",
          )}
          style={{ width: `${Math.min(100, s.dipScore)}%` }}
        />
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function SectorHeatmap() {
  const { data, isLoading, error } = useSectorOverview();

  const dipZone   = data?.sectors.filter(s => s.inDipZone) ?? [];
  const primed    = data?.sectors.filter(s => !s.inDipZone && s.nearOversold) ?? [];
  const watching  = data?.sectors.filter(s => !s.inDipZone && !s.nearOversold && s.dipScore > 25) ?? [];
  const extended  = data?.sectors.filter(s => !s.inDipZone && !s.nearOversold && s.dipScore <= 25) ?? [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="font-mono text-xs text-muted-foreground tracking-widest">SECTOR RADAR</div>
          <div className="font-mono text-[10px] text-muted-foreground/50 tracking-widest">
            SNAPBACK READINESS BY SECTOR · RSI + 5D PULLBACK
          </div>
        </div>
        {!isLoading && data && (
          <div className="text-right font-mono text-[10px] text-muted-foreground">
            {dipZone.length + primed.length > 0
              ? <span className="text-cyan-400 font-bold">{dipZone.length + primed.length} sectors active</span>
              : <span>no setups yet</span>
            }
          </div>
        )}
      </div>

      {/* How to read */}
      <div className="flex flex-wrap gap-2 text-[10px] font-mono">
        {[
          { color: "bg-cyan-400", label: "DIP ZONE — oversold, setup ready" },
          { color: "bg-green-400", label: "PRIMED — approaching" },
          { color: "bg-yellow-400", label: "WATCH — cooling" },
          { color: "bg-muted-foreground/30", label: "EXTENDED — no setup" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1 text-muted-foreground">
            <div className={cn("w-2 h-2 rounded-full", color)} />
            {label}
          </div>
        ))}
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <div className="font-mono text-sm text-muted-foreground text-center py-6">
          Failed to load sector data
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {data?.sectors.map(s => (
            <SectorTile key={s.symbol} s={s} />
          ))}
        </div>
      )}

      {/* Insight bar */}
      {!isLoading && data && (
        <div className="rounded-lg border border-border/40 bg-muted/10 px-4 py-3 font-mono text-xs text-muted-foreground">
          {dipZone.length > 0
            ? <>🔵 <span className="text-cyan-400 font-bold">{dipZone.map(s => s.symbol).join(", ")}</span> in the dip zone — scan for active setups in those sectors.</>
            : primed.length > 0
            ? <>🟢 <span className="text-green-400 font-bold">{primed.map(s => s.symbol).join(", ")}</span> approaching oversold — monitor closely for entries.</>
            : watching.length > 0
            ? <>🟡 <span className="text-yellow-400 font-bold">{watching.map(s => s.symbol).join(", ")}</span> cooling off — patience, setups forming.</>
            : <>All sectors extended — no Snapback setups right now. Let the market breathe.</>
          }
        </div>
      )}
    </div>
  );
}
