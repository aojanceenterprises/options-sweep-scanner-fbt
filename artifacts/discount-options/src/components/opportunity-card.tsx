import * as React from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { DiscountOpportunity } from "@workspace/api-client-react";
import { TrendingUp, TrendingDown, Minus, Flame, CheckCircle2, Circle, Star, Zap } from "lucide-react";

interface OpportunityCardProps {
  opportunity: DiscountOpportunity & {
    underlyingPctOffLow?:  number | null;
    underlyingTrend?:      string | null;
    underlyingRecentDrop?: boolean | null;
    convictionScore?:      number | null;
    volOiRatio?:           number | null;
    underlyingDropPct?:    number | null;
    target1?:              number | null;
    target2?:              number | null;
    target3?:              number | null;
    target1Hit?:           boolean | null;
    target2Hit?:           boolean | null;
    target3Hit?:           boolean | null;
    recommendedTarget?:    string | null;
    reason?:               string | null;
  };
  delay?: number;
  extraCount?: number; // number of additional contracts hidden (best-only mode)
}

const TIER_VARIANT: Record<string, string> = {
  bounce:   "bounce",
  swing:    "swing",
  position: "position",
  flash:    "spikedown", // reuses spikedown badge styling
};

const TIER_LABEL: Record<string, string> = {
  bounce:   "BOUNCE",
  swing:    "SWING",
  position: "POSITION",
  flash:    "⚡ FLASH",
};

export function OpportunityCard({ opportunity: opp, delay = 0, extraCount = 0 }: OpportunityCardProps) {
  const pctOffLow  = opp.underlyingPctOffLow as number | null | undefined;
  const trend      = opp.underlyingTrend as string | null | undefined;
  const recentDrop = opp.underlyingRecentDrop;
  const conviction = opp.convictionScore;
  const volOi      = opp.volOiRatio;
  const recTarget  = opp.recommendedTarget;

  const trendConfig = {
    up:   { icon: TrendingUp,   color: "text-emerald-400", label: "recovering" },
    flat: { icon: Minus,        color: "text-amber-400",   label: "consolidating" },
    down: { icon: TrendingDown, color: "text-red-400",     label: "declining" },
  } as const;
  const trendInfo = trend && trend in trendConfig ? trendConfig[trend as keyof typeof trendConfig] : null;

  const convictionCls =
    (conviction ?? 0) >= 70 ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40" :
    (conviction ?? 0) >= 50 ? "bg-amber-500/20  text-amber-400  border-amber-500/40"  :
    (conviction ?? 0) >= 35 ? "bg-orange-500/20 text-orange-400 border-orange-500/40" :
                               "bg-secondary     text-muted-foreground border-border";

  // Targets
  const targets = [
    { label: "T1", price: opp.target1, hit: opp.target1Hit, key: "conservative", pct: "+50%" },
    { label: "T2", price: opp.target2, hit: opp.target2Hit, key: "moderate",     pct: "+100%" },
    { label: "T3", price: opp.target3, hit: opp.target3Hit, key: "aggressive",   pct: "+200%" },
  ];

  return (
    <Link href={`/opportunities/${opp.id}`} className="block h-full group">
      <Card
        className="h-full border-border hover:border-primary/50 transition-colors animate-in fade-in slide-in-from-bottom-4 duration-500 fill-mode-both cursor-pointer"
        style={{ animationDelay: `${delay}ms` }}
      >
        <div className="absolute top-0 left-0 w-1 h-full bg-border group-hover:bg-primary transition-colors" />
        <div className="p-4 flex flex-col h-full gap-3">

          {/* ── Header ── */}
          <div className="flex justify-between items-start">
            <div>
              <h3 className="text-2xl font-bold font-sans tracking-tight">{opp.symbol}</h3>
              <p className="text-[10px] text-muted-foreground font-mono truncate max-w-[120px] mt-0.5">
                {opp.companyName}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <Badge variant={TIER_VARIANT[opp.tier] as any} className="uppercase text-[10px]">
                {TIER_LABEL[opp.tier] ?? opp.tier}
              </Badge>
              {conviction != null && (
                <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 border rounded-sm ${convictionCls}`}>
                  {conviction} conviction
                </span>
              )}
              {extraCount > 0 && (
                <span className="text-[9px] font-mono text-muted-foreground/60 border border-border/40 px-1.5 py-0.5 rounded-sm">
                  +{extraCount} contract{extraCount !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          </div>

          {/* ── Reason ── */}
          {opp.reason && (
            <div className="text-[10px] font-mono text-muted-foreground bg-secondary/30 px-2 py-1.5 border border-border/50 rounded-sm">
              {opp.reason}
            </div>
          )}

          {/* ── Price stats ── */}
          <div className="grid grid-cols-2 gap-y-2 gap-x-2">
            <div>
              <div className="text-[9px] text-muted-foreground font-mono mb-0.5 uppercase tracking-wider">Discount</div>
              <div className="text-xl font-mono font-bold text-primary">-{opp.discountPct.toFixed(1)}%</div>
            </div>
            <div className="text-right">
              <div className="text-[9px] text-muted-foreground font-mono mb-0.5 uppercase tracking-wider">Current</div>
              <div className="text-xl font-mono">${opp.currentPrice.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[9px] text-muted-foreground font-mono mb-0.5 uppercase tracking-wider">Strike / Exp</div>
              <div className="text-xs font-mono">
                ${opp.strike}C &middot; {new Date(opp.expiry + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] text-muted-foreground font-mono mb-0.5 uppercase tracking-wider">Vol/OI · Volume</div>
              <div className={`text-xs font-mono ${(volOi ?? 0) > 1.0 ? "text-emerald-400 font-bold" : (volOi ?? 0) > 0.4 ? "text-amber-400" : "text-muted-foreground"}`}>
                {volOi != null ? `${volOi.toFixed(1)}×` : "—"}
                {(opp as any).dayVolume > 0 && (
                  <span className="text-muted-foreground font-normal ml-1">
                    · {(opp as any).dayVolume >= 1_000
                        ? `${((opp as any).dayVolume / 1_000).toFixed(1)}k`
                        : (opp as any).dayVolume}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ── Targets ── */}
          <div className="space-y-1">
            <div className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest">Targets</div>
            <div className="grid grid-cols-3 gap-1">
              {targets.map((t) => (
                <div
                  key={t.label}
                  className={`flex flex-col items-center p-1.5 border rounded-sm relative
                    ${t.hit ? "border-emerald-500/50 bg-emerald-500/10" : "border-border/50 bg-secondary/20"}
                    ${recTarget === t.key && !t.hit ? "border-amber-500/40" : ""}
                  `}
                >
                  {recTarget === t.key && !t.hit && (
                    <Star className="absolute top-0.5 right-0.5 w-2 h-2 text-amber-400 fill-amber-400" />
                  )}
                  <span className={`text-[8px] font-mono ${t.hit ? "text-emerald-400" : "text-muted-foreground/60"}`}>{t.pct}</span>
                  {t.price != null ? (
                    <div className="flex items-center gap-0.5">
                      {t.hit
                        ? <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                        : <Circle className="w-2.5 h-2.5 text-muted-foreground/30" />}
                      <span className={`text-[10px] font-mono font-bold ${t.hit ? "text-emerald-400" : "text-muted-foreground"}`}>
                        ${t.price.toFixed(2)}
                      </span>
                    </div>
                  ) : (
                    <span className="text-[9px] text-muted-foreground/30">—</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* ── Signal / Context ── */}
          {recentDrop && (
            <div className="flex items-center gap-1.5 text-red-400">
              <Flame className="w-3 h-3 shrink-0" />
              <span className="text-[10px] font-mono font-bold tracking-wide">GAP DOWN — bounce setup</span>
            </div>
          )}
          {!recentDrop && trendInfo && pctOffLow != null && (
            <div className={`flex items-center gap-1.5 ${trendInfo.color}`}>
              <trendInfo.icon className="w-3 h-3 shrink-0" />
              <span className="text-[10px] font-mono">
                Stock {trendInfo.label}{pctOffLow > 0 ? ` · +${pctOffLow.toFixed(1)}% off low` : ""}
              </span>
            </div>
          )}
          {volOi != null && volOi > 1.0 && (
            <div className="flex items-center gap-1.5 text-emerald-400">
              <Zap className="w-3 h-3 shrink-0" />
              <span className="text-[10px] font-mono font-bold">{volOi.toFixed(1)}× unusual call volume</span>
            </div>
          )}

          {/* ── Footer ── */}
          <div className="mt-auto pt-2 border-t border-border flex justify-between items-center">
            <div className="text-[9px] font-mono text-muted-foreground">DTE: {opp.dte}</div>
            {(opp as any).triggerDate ? (
              <div className="text-[9px] font-mono flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] inline-block shrink-0" />
                <span className="text-[#22c55e]">
                  {new Date((opp as any).triggerDate + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </div>
            ) : (
              <div className="text-[9px] font-mono text-muted-foreground">
                Peak {new Date(opp.peakDate + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </div>
            )}
          </div>
        </div>
      </Card>
    </Link>
  );
}
