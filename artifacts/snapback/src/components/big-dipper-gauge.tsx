import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { dipLabelForRsi } from "@/components/dip-meter";

// ─── Gauge geometry ───────────────────────────────────────────────────────────
const CX = 100, CY = 108, R = 80, SW = 20, NEEDLE = 66;

function scoreToXY(score: number, r: number) {
  const angle = (180 + (Math.min(Math.max(score, 0), 100) / 100) * 180) * (Math.PI / 180);
  return { x: CX + r * Math.cos(angle), y: CY + r * Math.sin(angle) };
}

function arcPath(s1: number, s2: number, r = R) {
  const p1 = scoreToXY(s1, r);
  const p2 = scoreToXY(s2, r);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

// ─── Zones ────────────────────────────────────────────────────────────────────
// score 0 = PEAK (market at highs, bad for setups)
// score 100 = DEEP DIP (prime Snapback zone)

const ZONES = [
  {
    from: 0, to: 20,
    fill: "#dc2626",
    label: "PEAK",
    textColor: "text-red-400",
    action: "STAND ASIDE",
    actionDetail: "No new positions — market at highs",
    sizing: "0%",
    sizingColor: "text-red-400",
  },
  {
    from: 20, to: 40,
    fill: "#f97316",
    label: "EXTENDED",
    textColor: "text-orange-400",
    action: "HOLD OFF",
    actionDetail: "Let active trades run, no new entries",
    sizing: "25%",
    sizingColor: "text-orange-400",
  },
  {
    from: 40, to: 60,
    fill: "#eab308",
    label: "NEUTRAL",
    textColor: "text-yellow-400",
    action: "BE SELECTIVE",
    actionDetail: "Prime & Apex tickers only, reduced size",
    sizing: "50%",
    sizingColor: "text-yellow-400",
  },
  {
    from: 60, to: 80,
    fill: "#22c55e",
    label: "PRIMED",
    textColor: "text-green-400",
    action: "TAKE SIGNALS",
    actionDetail: "Take all confirmed setups, standard size",
    sizing: "75%",
    sizingColor: "text-green-400",
  },
  {
    from: 80, to: 100,
    fill: "#06b6d4",
    label: "DEEP DIP",
    textColor: "text-cyan-400",
    action: "LOAD UP",
    actionDetail: "Full size — this is what we wait for",
    sizing: "100%",
    sizingColor: "text-cyan-400",
  },
];

function zoneFor(score: number) {
  return (
    ZONES.find(z => score >= z.from && (z.to === 100 ? score <= z.to : score < z.to)) ??
    ZONES[ZONES.length - 1]
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export interface BigDipperGaugeProps {
  score: number;
  spyRsi?: number;
  spyChangePercent?: number;
  pullbackPct?: number;
  currentPrice?: number;
  recentBreadth?: number;
  description?: string;
  loading?: boolean;
}

export function BigDipperGauge({
  score,
  spyRsi,
  spyChangePercent,
  pullbackPct,
  currentPrice,
  recentBreadth,
  description,
  loading,
}: BigDipperGaugeProps) {
  const zone = zoneFor(score);
  const needle = scoreToXY(score, NEEDLE);
  const TICK_OUTER = R + SW / 2 + 3;
  const TICK_INNER = R - SW / 2 - 3;

  return (
    <div className="space-y-4">
      {/* Title row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg leading-none">✦</span>
          <div>
            <div className="font-mono text-xs text-muted-foreground tracking-widest">BIG DIPPER INDEX</div>
            <div className="font-mono text-[10px] text-muted-foreground/50 tracking-widest">SETUP READINESS · SPY + WATCHLIST</div>
          </div>
        </div>
        {!loading && recentBreadth !== undefined && (
          <div className="text-right">
            <div className="font-mono text-[10px] text-muted-foreground tracking-widest">BREADTH</div>
            <div className="font-mono text-sm font-bold text-primary">{recentBreadth} tickers</div>
            <div className="font-mono text-[10px] text-muted-foreground">signaling · 3d</div>
          </div>
        )}
      </div>

      {loading ? (
        <Skeleton className="h-56 w-full rounded-xl" />
      ) : (
        <>
          {/* Gauge SVG */}
          <div className="flex flex-col items-center">
            <svg viewBox="0 24 200 100" className="w-full max-w-[300px]">
              {/* Shadow track */}
              <path d={arcPath(0, 100)} fill="none" stroke="#0f172a" strokeWidth={SW + 4} strokeLinecap="butt" />
              {/* Background track */}
              <path d={arcPath(0, 100)} fill="none" stroke="#1e293b" strokeWidth={SW} strokeLinecap="butt" />

              {/* Zone arcs */}
              {ZONES.map(z => (
                <path
                  key={z.label}
                  d={arcPath(z.from, z.to)}
                  fill="none"
                  stroke={z.fill}
                  strokeWidth={SW - 2}
                  strokeLinecap="butt"
                />
              ))}

              {/* Zone divider ticks */}
              {[20, 40, 60, 80].map(ts => {
                const outer = scoreToXY(ts, TICK_OUTER);
                const inner = scoreToXY(ts, TICK_INNER);
                return (
                  <line key={ts}
                    x1={outer.x.toFixed(2)} y1={outer.y.toFixed(2)}
                    x2={inner.x.toFixed(2)} y2={inner.y.toFixed(2)}
                    stroke="#0f172a" strokeWidth={3}
                  />
                );
              })}

              {/* Edge labels */}
              {[{ s: 2, t: "PEAK" }, { s: 98, t: "DIP" }].map(({ s, t }) => {
                const pt = scoreToXY(s, R + SW / 2 + 13);
                return (
                  <text key={t} x={pt.x.toFixed(2)} y={(pt.y + 4).toFixed(2)}
                    textAnchor="middle" fill="#475569"
                    fontSize="5.5" fontFamily="monospace" fontWeight="600">
                    {t}
                  </text>
                );
              })}

              {/* Needle shadow */}
              <line x1={CX} y1={CY} x2={needle.x.toFixed(2)} y2={needle.y.toFixed(2)}
                stroke="rgba(0,0,0,0.5)" strokeWidth={5} strokeLinecap="round" />
              {/* Needle */}
              <line x1={CX} y1={CY} x2={needle.x.toFixed(2)} y2={needle.y.toFixed(2)}
                stroke="white" strokeWidth={2.5} strokeLinecap="round" />

              {/* Hub */}
              <circle cx={CX} cy={CY} r={8} fill="#0f172a" stroke="#334155" strokeWidth={2} />
              <circle cx={CX} cy={CY} r={4} fill="white" />

              {/* Score */}
              <text x={CX} y={CY - 18} textAnchor="middle"
                fill={zone.fill} fontSize="28" fontWeight="900" fontFamily="monospace">
                {score}
              </text>
            </svg>

            {/* Zone + action block */}
            <div className="text-center -mt-2 space-y-1">
              <div className={cn("font-mono font-black text-2xl tracking-tight", zone.textColor)}>
                {zone.label}
              </div>
            </div>
          </div>

          {/* ── Action card ──────────────────────────────────────────────────── */}
          <div className={cn(
            "rounded-lg border px-4 py-3 flex items-center justify-between gap-4",
            score >= 80 ? "border-cyan-500/40 bg-cyan-950/20"
            : score >= 60 ? "border-green-500/30 bg-green-950/15"
            : score >= 40 ? "border-yellow-500/25 bg-yellow-950/10"
            : score >= 20 ? "border-orange-500/25 bg-orange-950/10"
            : "border-red-500/25 bg-red-950/10"
          )}>
            <div>
              <div className={cn("font-mono font-black text-base tracking-wide", zone.textColor)}>
                {zone.action}
              </div>
              <div className="font-mono text-xs text-muted-foreground mt-0.5">
                {zone.actionDetail}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono text-[10px] text-muted-foreground tracking-widest mb-0.5">POSITION SIZE</div>
              <div className={cn("font-mono font-black text-2xl", zone.sizingColor)}>
                {zone.sizing}
              </div>
            </div>
          </div>

          {/* ── Stats grid ───────────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border/50">
            <div>
              <div className="text-[10px] font-mono text-muted-foreground tracking-widest">SPY DIP</div>
              <div className={cn("font-mono font-bold text-base mt-0.5", spyRsi != null ? dipLabelForRsi(spyRsi).color : "")}>
                {spyRsi != null ? dipLabelForRsi(spyRsi).label : "—"}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-muted-foreground tracking-widest">7D CHANGE</div>
              <div className={cn("font-mono font-bold text-base mt-0.5",
                spyChangePercent != null && spyChangePercent >= 0 ? "text-green-400" : "text-red-400"
              )}>
                {spyChangePercent != null
                  ? `${spyChangePercent >= 0 ? "+" : ""}${spyChangePercent.toFixed(2)}%`
                  : "—"}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-muted-foreground tracking-widest">5D PULLBACK</div>
              <div className="font-mono font-bold text-base mt-0.5">
                {pullbackPct != null ? `-${pullbackPct.toFixed(2)}%` : "—"}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-muted-foreground tracking-widest">SPY PRICE</div>
              <div className="font-mono font-bold text-base mt-0.5">
                {currentPrice != null ? `$${currentPrice.toFixed(2)}` : "—"}
              </div>
            </div>
          </div>

          {/* ── Description ──────────────────────────────────────────────────── */}
          {description && (
            <p className="font-mono text-xs text-muted-foreground leading-relaxed border-t border-border/50 pt-3">
              {description}
            </p>
          )}
        </>
      )}
    </div>
  );
}
