import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

// ─── Gauge geometry ───────────────────────────────────────────────────────────
const CX = 100, CY = 108, R = 80, SW = 20, NEEDLE = 66;

// score 0 = left (market at peak, bad for setups)
// score 100 = right (deep dip, prime entry zone)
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
const ZONES = [
  { from: 0,  to: 20,  fill: "#dc2626", label: "PEAK",      sublabel: "Market at highs · wait",      textColor: "text-red-400"    },
  { from: 20, to: 40,  fill: "#f97316", label: "EXTENDED",  sublabel: "Running hot · stay patient",   textColor: "text-orange-400" },
  { from: 40, to: 60,  fill: "#eab308", label: "NEUTRAL",   sublabel: "Consolidating · stay ready",   textColor: "text-yellow-400" },
  { from: 60, to: 80,  fill: "#22c55e", label: "PRIMED",    sublabel: "Dip forming · watch closely",  textColor: "text-green-400"  },
  { from: 80, to: 100, fill: "#06b6d4", label: "DEEP DIP",  sublabel: "Prime zone · load setups",     textColor: "text-cyan-400"   },
];

function zoneFor(score: number) {
  return ZONES.find(z => score >= z.from && (z.to === 100 ? score <= z.to : score < z.to)) ?? ZONES[4];
}

// ─── Component ────────────────────────────────────────────────────────────────

export interface BigDipperGaugeProps {
  score: number;
  spyRsi?: number;
  spyChangePercent?: number;
  pullbackPct?: number;
  currentPrice?: number;
  description?: string;
  loading?: boolean;
}

export function BigDipperGauge({
  score,
  spyRsi,
  spyChangePercent,
  pullbackPct,
  currentPrice,
  description,
  loading,
}: BigDipperGaugeProps) {
  const zone = zoneFor(score);
  const needle = scoreToXY(score, NEEDLE);
  const TICK_OUTER = R + SW / 2 + 3;
  const TICK_INNER = R - SW / 2 - 3;
  const LABEL_R = R + SW / 2 + 13;

  const edgeLabels: { score: number; text: string }[] = [
    { score: 0,   text: "PEAK"  },
    { score: 100, text: "DIP"   },
  ];

  const zoneLabels: { score: number; text: string }[] = [
    { score: 10,  text: "PEAK"     },
    { score: 30,  text: "EXT"      },
    { score: 50,  text: "NEUT"     },
    { score: 70,  text: "PRIMED"   },
    { score: 90,  text: "DEEP DIP" },
  ];

  return (
    <div className="space-y-4">
      {/* Title */}
      <div className="flex items-center gap-2">
        <span className="text-lg">✦</span>
        <div>
          <div className="font-mono text-xs text-muted-foreground tracking-widest">BIG DIPPER INDEX</div>
          <div className="font-mono text-[10px] text-muted-foreground/60 tracking-widest">SETUP READINESS · SPY BASED</div>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-52 w-full rounded-xl" />
      ) : (
        <>
          {/* Gauge */}
          <div className="flex flex-col items-center">
            <svg viewBox="0 24 200 100" className="w-full max-w-[280px]">
              {/* Track shadow */}
              <path d={arcPath(0, 100, R)} fill="none" stroke="#0f172a" strokeWidth={SW + 4} strokeLinecap="butt" />
              {/* Track background */}
              <path d={arcPath(0, 100, R)} fill="none" stroke="#1e293b" strokeWidth={SW} strokeLinecap="butt" />

              {/* Zone arcs — always fully visible; needle indicates position */}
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
                  <line
                    key={ts}
                    x1={outer.x.toFixed(2)} y1={outer.y.toFixed(2)}
                    x2={inner.x.toFixed(2)} y2={inner.y.toFixed(2)}
                    stroke="#0f172a" strokeWidth={3}
                  />
                );
              })}

              {/* Edge labels */}
              {edgeLabels.map(({ score: s, text }) => {
                const pt = scoreToXY(s, LABEL_R);
                return (
                  <text key={text} x={pt.x.toFixed(2)} y={(pt.y + 4).toFixed(2)} textAnchor="middle"
                    fill="#475569" fontSize="5.5" fontFamily="monospace" fontWeight="600">
                    {text}
                  </text>
                );
              })}

              {/* Needle shadow */}
              <line
                x1={CX} y1={CY}
                x2={needle.x.toFixed(2)} y2={needle.y.toFixed(2)}
                stroke="rgba(0,0,0,0.4)" strokeWidth={5} strokeLinecap="round"
              />
              {/* Needle */}
              <line
                x1={CX} y1={CY}
                x2={needle.x.toFixed(2)} y2={needle.y.toFixed(2)}
                stroke="white" strokeWidth={2.5} strokeLinecap="round"
              />

              {/* Hub */}
              <circle cx={CX} cy={CY} r={8} fill="#0f172a" stroke="#334155" strokeWidth={2} />
              <circle cx={CX} cy={CY} r={4} fill="white" />

              {/* Score in center of arc */}
              <text x={CX} y={CY - 18} textAnchor="middle"
                fill={zone.fill} fontSize="28" fontWeight="900" fontFamily="monospace">
                {score}
              </text>
            </svg>

            {/* Zone name below gauge */}
            <div className="text-center -mt-2">
              <div className={cn("font-mono font-black text-2xl tracking-tight", zone.textColor)}>
                {zone.label}
              </div>
              <div className="font-mono text-xs text-muted-foreground mt-0.5">{zone.sublabel}</div>
            </div>
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border/50">
            <div>
              <div className="text-[10px] font-mono text-muted-foreground tracking-widest">SPY DIP</div>
              <div className="font-mono font-bold text-base mt-0.5">{spyRsi?.toFixed(1) ?? "—"}</div>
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
              <div className="text-[10px] font-mono text-muted-foreground tracking-widest">FROM HIGH</div>
              <div className="font-mono font-bold text-base mt-0.5">
                {pullbackPct != null ? `-${pullbackPct.toFixed(1)}%` : "—"}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-muted-foreground tracking-widest">SPY PRICE</div>
              <div className="font-mono font-bold text-base mt-0.5">
                {currentPrice != null ? `$${currentPrice.toFixed(2)}` : "—"}
              </div>
            </div>
          </div>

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
