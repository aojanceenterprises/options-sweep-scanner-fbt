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

interface SectorMeta {
  emoji: string;
  category: string;
  description: string;
}

const SECTOR_META: Record<string, SectorMeta> = {
  SPY: {
    emoji: "🇺🇸",
    category: "S&P 500",
    description: "500 largest U.S. companies — the market benchmark",
  },
  QQQ: {
    emoji: "📈",
    category: "Nasdaq 100",
    description: "Top 100 non-financial tech & growth stocks",
  },
  IWM: {
    emoji: "📊",
    category: "Small Caps",
    description: "2,000 smaller U.S. growth companies (Russell)",
  },
  XLK: {
    emoji: "💻",
    category: "Technology",
    description: "Big tech, semiconductors & software giants",
  },
  XLF: {
    emoji: "🏦",
    category: "Financials",
    description: "Banks, insurance & Wall Street brokerages",
  },
  XLE: {
    emoji: "⚡",
    category: "Energy",
    description: "Oil majors, natural gas & renewables",
  },
  XLY: {
    emoji: "🛍️",
    category: "Consumer",
    description: "Retail, autos, travel & leisure spending",
  },
  XLV: {
    emoji: "🏥",
    category: "Healthcare",
    description: "Pharma, biotech, devices & hospital groups",
  },
  XLC: {
    emoji: "📡",
    category: "Comm. Services",
    description: "Social media, telecom, gaming & streaming",
  },
  XLI: {
    emoji: "🏗️",
    category: "Industrials",
    description: "Aerospace, defense, transport & machinery",
  },
  XLB: {
    emoji: "⚗️",
    category: "Materials",
    description: "Mining, chemicals, packaging & construction",
  },
  XLU: {
    emoji: "🔌",
    category: "Utilities",
    description: "Electric, water & gas utility companies",
  },
  GLD: {
    emoji: "🥇",
    category: "Gold / Metals",
    description: "Physical gold — inflation hedge & safe haven",
  },
  NASA: {
    emoji: "🚀",
    category: "Space Innovators",
    description: "Space tech, satellites & launch companies (Tema ETF)",
  },
  UFO: {
    emoji: "🛸",
    category: "Space (Satellites)",
    description: "Satellite operators, launch providers & exploration",
  },
};

function dipColors(score: number, inDipZone: boolean, nearOversold: boolean) {
  if (inDipZone) return {
    border: "border-cyan-500/70",
    bg: "bg-cyan-950/50",
    rsiColor: "text-cyan-300",
    badge: "bg-cyan-500/25 text-cyan-300 border-cyan-500/50",
    badgeText: "DIP ZONE",
    glow: "shadow-[0_0_24px_rgba(6,182,212,0.25)]",
    barColor: "bg-cyan-400",
    dot: "bg-cyan-400",
    accentLine: "border-t border-cyan-500/20",
  };
  if (nearOversold) return {
    border: "border-green-500/60",
    bg: "bg-green-950/30",
    rsiColor: "text-green-300",
    badge: "bg-green-500/20 text-green-300 border-green-500/40",
    badgeText: "PRIMED",
    glow: "shadow-[0_0_14px_rgba(34,197,94,0.18)]",
    barColor: "bg-green-400",
    dot: "bg-green-400",
    accentLine: "border-t border-green-500/20",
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
    accentLine: "border-t border-yellow-500/15",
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
    accentLine: "border-t border-border/20",
  };
}

// ─── Single sector tile ───────────────────────────────────────────────────────

function SectorTile({ s, compact = false }: { s: SectorData; compact?: boolean }) {
  const colors = dipColors(s.dipScore, s.inDipZone, s.nearOversold);
  const meta = SECTOR_META[s.symbol] ?? { emoji: "📉", category: s.name, description: "" };
  const changePositive = s.changePct >= 0;
  const dipInfo = dipLabelForRsi(s.rsi);

  if (compact) {
    return (
      <div className={cn(
        "rounded-lg border flex flex-col transition-all",
        colors.border, colors.bg, colors.glow,
      )}>
        {/* Header */}
        <div className="px-2.5 pt-2.5 pb-1.5 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <img
              src={`https://assets.parqet.com/logos/symbol/${s.symbol}?format=png`}
              alt={s.symbol}
              width={22}
              height={22}
              className="rounded-full object-contain bg-white/5 shrink-0"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
            <div className="min-w-0">
              <div className="font-mono font-black text-[11px] tracking-tight leading-none">{s.symbol}</div>
              <div className="font-semibold text-[10px] text-foreground/70 leading-tight truncate">{meta.category}</div>
            </div>
          </div>
          <span className={cn(
            "font-mono text-[8px] font-bold px-1.5 py-0.5 rounded border tracking-wider shrink-0 whitespace-nowrap",
            colors.badge,
          )}>
            {colors.badgeText}
          </span>
        </div>
        {/* Body */}
        <div className={cn("px-2.5 pt-1.5 pb-2.5 flex flex-col gap-1.5 flex-1", colors.accentLine)}>
          <div className="flex items-end justify-between">
            <div>
              <span className="font-mono text-[8px] text-muted-foreground/50 tracking-widest">THE DIP</span>
              <div className={cn("font-mono font-black text-sm leading-none mt-0.5", dipInfo.color)}>
                {dipInfo.label}
              </div>
            </div>
            <div className={cn(
              "font-mono text-[11px] font-bold tabular-nums",
              changePositive ? "text-green-400" : "text-red-400"
            )}>
              {changePositive ? "+" : ""}{s.changePct.toFixed(1)}%
            </div>
          </div>
          <div className="space-y-1 mt-auto">
            <div className="flex justify-between font-mono text-[8px] text-muted-foreground/40">
              <span>READINESS</span>
              <span>{Math.min(100, s.dipScore)}%</span>
            </div>
            <div className="h-1 w-full rounded-full bg-muted/30 overflow-hidden">
              <div
                className={cn("h-full rounded-full transition-all", colors.barColor)}
                style={{ width: `${Math.min(100, s.dipScore)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(
      "rounded-xl border flex flex-col transition-all",
      colors.border, colors.bg, colors.glow,
    )}>

      {/* ── Header ─────────────────────────────────────────── */}
      <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          {/* Logo */}
          <div className="relative shrink-0">
            <img
              src={`https://assets.parqet.com/logos/symbol/${s.symbol}?format=png`}
              alt={s.symbol}
              width={40}
              height={40}
              className="rounded-full object-contain bg-white/5 p-0.5"
              onError={(e) => {
                const el = e.target as HTMLImageElement;
                el.style.display = "none";
                const fb = el.nextElementSibling as HTMLElement | null;
                if (fb) fb.style.display = "flex";
              }}
            />
            <div
              className="w-10 h-10 rounded-full bg-muted/30 items-center justify-center text-xl hidden"
              aria-hidden="true"
            >
              {meta.emoji}
            </div>
          </div>

          {/* Name block */}
          <div className="min-w-0">
            <div className="font-mono font-black text-base tracking-tight leading-tight">{s.symbol}</div>
            <div className="font-semibold text-sm text-foreground/85 leading-tight">{meta.category}</div>
            <div className="text-[11px] text-muted-foreground/65 leading-snug mt-0.5 pr-1">{meta.description}</div>
          </div>
        </div>

        {/* Status badge */}
        <span className={cn(
          "font-mono text-[9px] font-bold px-2 py-1 rounded-md border tracking-widest shrink-0 mt-0.5 whitespace-nowrap",
          colors.badge,
        )}>
          {colors.badgeText}
        </span>
      </div>

      {/* ── Body ───────────────────────────────────────────── */}
      <div className={cn("px-4 pt-3 pb-4 flex flex-col gap-3 flex-1", colors.accentLine)}>

        {/* Dip status + change */}
        <div className="flex items-end justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] text-muted-foreground/55 tracking-widest">THE DIP</span>
            <span className={cn("font-mono font-black text-2xl leading-none", dipInfo.color)}>
              {dipInfo.label}
            </span>
          </div>
          <div className="flex flex-col items-end gap-1">
            {s.inUptrend
              ? <TrendingUp className="w-4 h-4 text-green-500/70" />
              : <TrendingDown className="w-4 h-4 text-red-500/70" />
            }
            <div className={cn(
              "font-mono text-sm font-bold tabular-nums",
              changePositive ? "text-green-400" : "text-red-400"
            )}>
              {changePositive ? "+" : ""}{s.changePct.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Pullback */}
        {s.pullbackPct > 0.5 && (
          <div className="font-mono text-[11px] text-muted-foreground/60">
            −{s.pullbackPct.toFixed(1)}% off recent high
          </div>
        )}

        {/* Snapback readiness bar */}
        <div className="space-y-1.5 mt-auto">
          <div className="flex justify-between font-mono text-[10px] text-muted-foreground/50">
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
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function SectorHeatmap({ compact = false }: { compact?: boolean } = {}) {
  const { data, isLoading, error } = useSectorOverview();

  const dipZone = data?.sectors.filter(s => s.inDipZone) ?? [];
  const primed  = data?.sectors.filter(s => !s.inDipZone && s.nearOversold) ?? [];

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

      {/* Legend */}
      <div className={cn("flex flex-wrap font-mono text-muted-foreground", compact ? "gap-2 text-[9px]" : "gap-4 text-[11px]")}>
        {[
          { dot: "bg-cyan-400",             label: compact ? "DIP ZONE" : "DIP ZONE — buy signal territory" },
          { dot: "bg-green-400",            label: compact ? "PRIMED"   : "PRIMED — approaching dip zone" },
          { dot: "bg-yellow-400",           label: compact ? "WATCH"    : "WATCH — pulling back" },
          ...(!compact ? [{ dot: "bg-muted-foreground/30", label: "EXTENDED — no setup yet" }] : []),
        ].map(({ dot, label }) => (
          <div key={label} className="flex items-center gap-1">
            <div className={cn("rounded-full shrink-0", dot, compact ? "w-1.5 h-1.5" : "w-2 h-2")} />
            {label}
          </div>
        ))}
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className={cn("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6" : "grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3")}>
          {Array.from({ length: compact ? 12 : 13 }).map((_, i) => (
            <Skeleton key={i} className={cn("rounded-xl", compact ? "h-24" : "h-52")} />
          ))}
        </div>
      ) : error ? (
        <div className="font-mono text-sm text-muted-foreground text-center py-6">
          Failed to load sector data
        </div>
      ) : (() => {
        // In compact mode, hide Extended sectors — they have no actionable setup
        const visible = compact
          ? (data?.sectors ?? []).filter(s => s.inDipZone || s.nearOversold || (!s.inDipZone && !s.nearOversold && s.dipScore > 10))
          : (data?.sectors ?? []);
        const hiddenCount = compact ? (data?.sectors.length ?? 0) - visible.length : 0;
        return (
          <>
            <div className={cn("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6" : "grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3")}>
              {visible.map(s => (
                <SectorTile key={s.symbol} s={s} compact={compact} />
              ))}
            </div>
            {compact && hiddenCount > 0 && (
              <div className="font-mono text-[9px] text-muted-foreground/35 tracking-widest text-center">
                +{hiddenCount} EXTENDED SECTORS HIDDEN · NO SETUPS
              </div>
            )}
          </>
        );
      })()}

      {/* Insight bar */}
      {!isLoading && data && (
        <div className="rounded-xl border border-border/40 bg-muted/10 px-4 py-3 font-mono text-xs text-muted-foreground leading-relaxed">
          {dipZone.length > 0 ? (
            <>
              🔵{" "}
              <span className="text-cyan-400 font-bold">{dipZone.map(s => s.symbol).join(", ")}</span>
              {" "}in the dip zone — these sectors are showing Snapback setups right now.
            </>
          ) : primed.length > 0 ? (
            <>
              🟢{" "}
              <span className="text-green-400 font-bold">{primed.map(s => s.symbol).join(", ")}</span>
              {" "}approaching the dip zone — watch closely for entry signals.
            </>
          ) : (
            <>All sectors extended — no Snapback setups right now. Let the market breathe.</>
          )}
        </div>
      )}
    </div>
  );
}
