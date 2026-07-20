import * as React from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import type { DiscountOpportunity } from "@workspace/api-client-react";
import { TrendingUp, TrendingDown, Minus, Flame } from "lucide-react";

interface OpportunityRowProps {
  opportunity: DiscountOpportunity & {
    underlyingPctOffLow?: number | null;
    underlyingTrend?: string | null;
    underlyingRecentDrop?: boolean | null;
  };
  isNew?: boolean; // triggered today
}

const TIER_VARIANT: Record<string, string> = {
  yolo:              "yolo",
  weekend:           "weekend",
  "black-friday":    "blackFriday",
  "black-friday-plus":"blackFridayPlus",
  "short-dated":     "shortDated",
};

const TIER_LABEL: Record<string, string> = {
  yolo:              "YOLO",
  weekend:           "WEEKEND",
  "black-friday":    "BLK FRI",
  "black-friday-plus":"BF PLUS",
  "short-dated":     "SHORT",
};

export function OpportunityRow({ opportunity: opp, isNew }: OpportunityRowProps) {
  const recentDrop = opp.underlyingRecentDrop;
  const trend      = opp.underlyingTrend as string | null | undefined;
  const pctOffLow  = opp.underlyingPctOffLow as number | null | undefined;
  const isYolo     = opp.tier === "yolo";

  const trendConfig = {
    up:   { icon: TrendingUp,   color: "text-emerald-400", label: "↑" },
    flat: { icon: Minus,        color: "text-amber-400",   label: "—" },
    down: { icon: TrendingDown, color: "text-red-400",     label: "↓" },
  } as const;
  const trendInfo = trend && trend in trendConfig ? trendConfig[trend as keyof typeof trendConfig] : null;

  const dteCls =
    (opp.dte ?? 99) <= 3 ? "text-red-400 font-bold" :
    (opp.dte ?? 99) <= 6 ? "text-orange-400 font-bold" :
    (opp.dte ?? 99) <= 13 ? "text-purple-400" :
    "text-muted-foreground";

  const discountCls =
    (opp.discountPct ?? 0) >= 75 ? "text-red-400" :
    (opp.discountPct ?? 0) >= 60 ? "text-orange-400" :
    "text-primary";

  const triggerDate = (opp as any).triggerDate as string | null;
  const todayStr = new Date().toISOString().slice(0, 10);
  const firedToday = triggerDate === todayStr;

  const otmPct = opp.underlyingPrice > 0
    ? (((opp.strike - opp.underlyingPrice) / opp.underlyingPrice) * 100).toFixed(1)
    : null;

  const expiryLabel = new Date(opp.expiry + "T00:00:00").toLocaleDateString(undefined, {
    month: "short", day: "numeric",
  });

  const triggerLabel = triggerDate
    ? new Date(triggerDate + "T00:00:00").toLocaleDateString(undefined, {
        month: "short", day: "numeric",
      })
    : "—";

  return (
    <Link href={`/opportunities/${opp.id}`} className="block group">
      <div
        className={`
          relative grid items-center gap-0 border-b border-border/50
          hover:bg-secondary/60 transition-colors cursor-pointer
          ${firedToday ? "bg-primary/5 hover:bg-primary/10" : ""}
          opportunity-row
        `}
        style={{
          gridTemplateColumns: "7rem 4.5rem 6rem 5rem 8rem 3.5rem 4rem 7rem 6rem",
        }}
      >
        {/* NEW pip */}
        {firedToday && (
          <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />
        )}

        {/* Symbol */}
        <div className="px-3 py-2.5 flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold tracking-tight truncate">{opp.symbol}</span>
          {firedToday && (
            <span className="text-[9px] font-bold text-primary bg-primary/10 border border-primary/30 px-1 rounded-sm shrink-0">NEW</span>
          )}
        </div>

        {/* Tier */}
        <div className="px-1 py-2.5">
          <Badge variant={TIER_VARIANT[opp.tier] as any} className="text-[9px] px-1.5 py-0.5 uppercase">
            {TIER_LABEL[opp.tier] ?? opp.tier}
          </Badge>
        </div>

        {/* Discount */}
        <div className={`px-2 py-2.5 font-mono text-sm font-bold ${discountCls}`}>
          -{opp.discountPct.toFixed(1)}%
        </div>

        {/* Price */}
        <div className="px-2 py-2.5 font-mono text-sm text-right">
          ${opp.currentPrice.toFixed(2)}
        </div>

        {/* Strike / Exp */}
        <div className="px-2 py-2.5 font-mono text-xs text-muted-foreground">
          ${opp.strike} C&nbsp;·&nbsp;{expiryLabel}
        </div>

        {/* DTE */}
        <div className={`px-2 py-2.5 font-mono text-sm text-center ${dteCls}`}>
          {opp.dte}d
        </div>

        {/* % OTM */}
        <div className="px-2 py-2.5 font-mono text-xs text-muted-foreground text-right">
          {otmPct != null ? `${Number(otmPct) >= 0 ? "+" : ""}${otmPct}%` : "—"}
        </div>

        {/* Signal */}
        <div className="px-2 py-2.5 text-xs">
          {isYolo && recentDrop ? (
            <span className="flex items-center gap-1 text-red-400 font-mono font-bold text-[10px]">
              <Flame className="w-3 h-3 shrink-0" />GAP DOWN
            </span>
          ) : trendInfo ? (
            <span className={`flex items-center gap-1 font-mono text-[10px] ${trendInfo.color}`}>
              <trendInfo.icon className="w-3 h-3 shrink-0" />
              {pctOffLow != null && pctOffLow > 0 ? `+${pctOffLow.toFixed(1)}% low` : trendInfo.label}
            </span>
          ) : (
            <span className="text-muted-foreground font-mono text-[10px]">—</span>
          )}
        </div>

        {/* Triggered */}
        <div className="px-2 py-2.5 text-[10px] font-mono text-right">
          {triggerDate ? (
            <span className={firedToday ? "text-primary font-bold" : "text-muted-foreground"}>
              {firedToday ? "Today" : triggerLabel}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function OpportunityListHeader() {
  return (
    <div
      className="grid items-center gap-0 border-b border-border bg-secondary/30 sticky top-0 z-10"
      style={{
        gridTemplateColumns: "7rem 4.5rem 6rem 5rem 8rem 3.5rem 4rem 7rem 6rem",
      }}
    >
      {[
        ["px-3", "Symbol"],
        ["px-1", "Tier"],
        ["px-2", "Discount"],
        ["px-2 text-right", "Price"],
        ["px-2", "Strike / Exp"],
        ["px-2 text-center", "DTE"],
        ["px-2 text-right", "% OTM"],
        ["px-2", "Signal"],
        ["px-2 text-right", "Triggered"],
      ].map(([cls, label]) => (
        <div key={label} className={`py-2 text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 ${cls}`}>
          {label}
        </div>
      ))}
    </div>
  );
}
