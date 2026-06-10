import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { TrendingUp, TrendingDown } from "lucide-react";
import { dipLabelForRsi } from "@/components/dip-meter";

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

// Sector metadata: emoji icon + color accent per sector category
const SECTOR_META: Record<string, { emoji: string; category: string }> = {
  XLK: { emoji: "💻", category: "Technology" },
  XLF: { emoji: "🏦", category: "Financials" },
  XLE: { emoji: "⚡", category: "Energy" },
  XLY: { emoji: "🛍️", category: "Consumer" },
  XLV: { emoji: "🏥", category: "Healthcare" },
  XLC: { emoji: "📡", category: "Comm. Services" },
  XLI: { emoji: "🏗️", category: "Industrials" },
  XLB: { emoji: "⚗️", category: "Materials" },
  XLU: { emoji: "🔌", category: "Utilities" },
  IWM: { emoji: "📊", category: "Small Caps" },
  QQQ: { emoji: "📈", category: "Nasdaq 100" },
  GLD: { emoji: "🥇", category: "Gold / Metals" },
};

function dipColors(score: number, inDipZone: boolean, nearOversold: boolean) {
  if (inDipZone) return {
    border: "border-cyan-500/70",
    bg: "bg-cyan-950/50",
    rsiColor: "text-cyan-300",
    badge: "bg-cyan-500/25 text-cyan-300 border-cyan-500/50",
    badgeText: "DIP ZONE",
    glow: "shadow-[0_0_20px_rgba(6,182,212,0.3)]",
    barColor: "bg-cyan-400",
    dot: "bg-cyan-400",
  };
  if (nearOversold) return {
    border: "border-green-500/60",
    bg: "bg-green-950/30",
    rsiColor: "text-green-300",
    badge: "bg-green-500/20 text-green-300 border-green-500/40",
    badgeText: "PRIMED",
    glow: "shadow-[0_0_12px_rgba(34,197,94,0.2)]",
    barColor: "bg-green-400",
    dot: "bg-green-400",
  };
  if (score > 25) return {
    border: "border-yellow-500/40",
    bg: "bg-yellow-950/15",
    rsiColor: "text-yellow-400",
    badge: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    badgeText: "WATCH",
    glow: "",
    barColor: "bg-yellow-400",
    dot: "bg-yellow-400",
  };
  return {
    border: "border-border/40",
    bg: "bg-card/50",
    rsiColor: "text-muted-foreground",
    badge: "bg-muted/30 text-muted-foreground border-border/30",
    badgeText: "EXTENDED",
    glow: "",
    barColor: "bg-muted-foreground/30",
    dot: "bg-muted-foreground/40",
  };
}

// ─── Single sector tile ───────────────────────────────────────────────────────

function SectorTile({ s }: { s: SectorData }) {
  const colors = dipColors(s.dipScore, s.inDipZone, s.nearOversold);
  const meta = SECTOR_META[s.symbol] ?? { emoji: "📉", category: s.name };
  const changePositive = s.changePct >= 0;

  return (
    <div className={cn(
      "rounded-xl border p-4 flex flex-col gap-3 transition-all",
      colors.border, colors.bg, colors.glow,
    )}>
      {/* Top row: logo + symbol + badge */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {/* Sector logo — falls back to emoji */}
          <div className="relative shrink-0">
            <img
              src={`https://assets.parqet.com/logos/symbol/${s.symbol}?format=png`}
              alt={s.symbol}
              width={36}
              height={36}
              className="rounded-full object-contain bg-white/5 p-0.5"
              onError={(e) => {
                const el = e.target as HTMLImageElement;
                el.style.display = "none";
                const fb = el.nextElementSibling as HTMLElement | null;
                if (fb) fb.style.display = "flex";
              }}
            />
            {/* Fallback emoji */}
            <div
              className="w-9 h-9 rounded-full bg-muted/30 items-center justify-center text-lg hidden"
              aria-hidden="true"
            >
              {meta.emoji}
            </div>
          </div>
          <div>
            <div className="font-mono font-black text-base tracking-tight leading-tight">{s.symbol}</div>
            <div className="font-mono text-[10px] text-muted-foreground leading-tight">{meta.category}</div>
          </div>
        </div>

        {/* Status badge */}
        <span className={cn(
          "font-mono text-[9px] font-bold px-2 py-1 rounded-md border tracking-widest shrink-0 mt-0.5",
          colors.badge,
        )}>
          {colors.badgeText}
        </span>
      </div>

      {/* Dip + Trend */}
      <div className="flex items-end justify-between">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-[10px] text-muted-foreground tracking-widest">THE DIP</span>
          <span className={cn("font-mono font-black text-xl leading-none", dipLabelForRsi(s.rsi).color)}>
            {dipLabelForRsi(s.rsi).label}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          {s.inUptrend
            ? <TrendingUp className="w-4 h-4 text-green-500/70" />
            : <TrendingDown className="w-4 h-4 text-red-500/70" />
          }
          <div className={cn("font-mono text-[11px] font-semibold", changePositive ? "text-green-400" : "text-red-400")}>
            {changePositive ? "+" : ""}{s.changePct.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Pullback info */}
      {s.pullbackPct > 0.5 && (
        <div className="font-mono text-[10px] text-muted-foreground/70">
          −{s.pullbackPct.toFixed(1)}% off high
        </div>
      )}

      {/* Dip score bar */}
      <div className="space-y-1">
        <div className="flex justify-between font-mono text-[9px] text-muted-foreground/50">
          <span>SNAPBACK READINESS</span>
          <span>{Math.min(100, s.dipScore)}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-muted/30 overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all", colors.barColor)}
            style={{ width: `${Math.min(100, s.dipScore)}%` }}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function SectorHeatmap() {
  const { data, isLoading, error } = useSectorOverview();

  const dipZone  = data?.sectors.filter(s => s.inDipZone) ?? [];
  const primed   = data?.sectors.filter(s => !s.inDipZone && s.nearOversold) ?? [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="font-mono text-xs font-bold tracking-widest">SECTOR RADAR</div>
          <div className="font-mono text-[10px] text-muted-foreground/60 tracking-widest mt-0.5">
            SNAPBACK READINESS BY SECTOR · DIP + 5D PULLBACK
          </div>
        </div>
        <div className="flex items-center gap-3">
          {!isLoading && data && (
            <span className={cn(
              "font-mono text-[10px] font-bold",
              dipZone.length + primed.length > 0 ? "text-cyan-400" : "text-muted-foreground"
            )}>
              {dipZone.length + primed.length > 0
                ? `${dipZone.length + primed.length} sectors active`
                : "no setups yet"
              }
            </span>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-[10px] font-mono">
        {[
          { dot: "bg-cyan-400", label: "DIP ZONE" },
          { dot: "bg-green-400", label: "PRIMED" },
          { dot: "bg-yellow-400", label: "WATCH" },
          { dot: "bg-muted-foreground/30", label: "EXTENDED" },
        ].map(({ dot, label }) => (
          <div key={label} className="flex items-center gap-1.5 text-muted-foreground">
            <div className={cn("w-2 h-2 rounded-full", dot)} />
            {label}
          </div>
        ))}
      </div>

      {/* Grid — 3-col on md, 4-col on lg for bigger, more breathable cards */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="font-mono text-sm text-muted-foreground text-center py-6">
          Failed to load sector data
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {data?.sectors.map(s => (
            <SectorTile key={s.symbol} s={s} />
          ))}
        </div>
      )}

      {/* Insight bar */}
      {!isLoading && data && (
        <div className="rounded-xl border border-border/40 bg-muted/10 px-4 py-3 font-mono text-xs text-muted-foreground">
          {dipZone.length > 0
            ? <>🔵 <span className="text-cyan-400 font-bold">{dipZone.map(s => s.symbol).join(", ")}</span> in the dip zone — scan for active setups in those sectors.</>
            : primed.length > 0
            ? <>🟢 <span className="text-green-400 font-bold">{primed.map(s => s.symbol).join(", ")}</span> approaching oversold — monitor closely for entries.</>
            : <>All sectors extended — no Snapback setups right now. Let the market breathe.</>
          }
        </div>
      )}
    </div>
  );
}
