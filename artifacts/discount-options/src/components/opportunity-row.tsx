import * as React from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import type { DiscountOpportunity } from "@workspace/api-client-react";
import { CheckCircle2, Circle, Star } from "lucide-react";

type Opp = DiscountOpportunity & {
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

interface OpportunityRowProps {
  opportunity: Opp;
}

const TIER_VARIANT: Record<string, string> = {
  bounce:   "bounce",
  swing:    "swing",
  position: "position",
};

const TIER_LABEL: Record<string, string> = {
  bounce:   "BOUNCE",
  swing:    "SWING",
  position: "POSITION",
};

// ── Ticker Logo ───────────────────────────────────────────────────────────────
// Uses parqet.com's free symbol logo API. Falls back to a colored initial tile.
const LOGO_COLORS = [
  "bg-blue-600", "bg-orange-500", "bg-emerald-600",
  "bg-purple-600", "bg-red-600",  "bg-cyan-600",
  "bg-yellow-600", "bg-pink-600",
];

function TickerLogo({ symbol }: { symbol: string }) {
  const [failed, setFailed] = React.useState(false);
  const colorCls = LOGO_COLORS[symbol.charCodeAt(0) % LOGO_COLORS.length]!;

  if (failed) {
    return (
      <div className={`w-[22px] h-[22px] rounded-sm ${colorCls} flex items-center justify-center shrink-0`}>
        <span className="text-[9px] font-black text-white leading-none">{symbol[0]}</span>
      </div>
    );
  }

  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}?format=png`}
      alt={symbol}
      width={22}
      height={22}
      className="w-[22px] h-[22px] rounded-sm object-contain shrink-0 bg-white/5"
      onError={() => setFailed(true)}
    />
  );
}

// ── Conviction Badge ──────────────────────────────────────────────────────────
function ConvictionBadge({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="text-muted-foreground font-mono text-xs">—</span>;
  const cls =
    score >= 70 ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40" :
    score >= 50 ? "bg-amber-500/20  text-amber-400  border-amber-500/40"  :
    score >= 35 ? "bg-orange-500/20 text-orange-400 border-orange-500/40" :
                  "bg-secondary     text-muted-foreground border-border";
  return (
    <span className={`inline-flex items-center justify-center w-9 h-6 text-xs font-mono font-bold border rounded-sm ${cls}`}>
      {score}
    </span>
  );
}

// ── Target Cell ───────────────────────────────────────────────────────────────
function TargetCell({
  price, hit, isRec
}: { price: number | null | undefined; hit: boolean | null | undefined; isRec?: boolean }) {
  if (!price) return <span className="text-muted-foreground/40 font-mono text-xs">—</span>;
  return (
    <span className={`flex items-center gap-0.5 font-mono text-xs ${hit ? "text-emerald-400 font-bold" : "text-muted-foreground"}`}>
      {hit
        ? <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-400" />
        : <Circle className="w-3 h-3 shrink-0 text-muted-foreground/30" />}
      ${price.toFixed(2)}
      {isRec && !hit && <Star className="w-2.5 h-2.5 ml-0.5 text-amber-400 fill-amber-400 shrink-0" />}
    </span>
  );
}

// ── Column template ───────────────────────────────────────────────────────────
// Symbol(5) Conv(2.5) Why(16) Disc%(4) Price(3.5) Entry(3.5) Strike/Exp(7) DTE(2.5) OTM(3.5) Vol/OI(3.5) T1(4.5) T2(4.5) T3(4.5) Triggered(5)
export const LIST_COLS = "5rem 2.5rem 16rem 4rem 3.5rem 3.5rem 7rem 2.5rem 3.5rem 3.5rem 4.5rem 4.5rem 4.5rem 5rem";

// ── Row ───────────────────────────────────────────────────────────────────────
export function OpportunityRow({ opportunity: opp }: OpportunityRowProps) {
  const triggerDate  = (opp as any).triggerDate as string | null;
  const todayStr     = new Date().toISOString().slice(0, 10);
  const firedToday   = triggerDate === todayStr;

  const dteCls =
    (opp.dte ?? 99) <= 5  ? "text-red-400 font-bold" :
    (opp.dte ?? 99) <= 10 ? "text-orange-400 font-bold" :
    (opp.dte ?? 99) <= 20 ? "text-amber-400" :
    "text-muted-foreground";

  const discountCls =
    (opp.discountPct ?? 0) >= 70 ? "text-red-400" :
    (opp.discountPct ?? 0) >= 55 ? "text-orange-400" :
    "text-primary";

  const otmPct = opp.underlyingPrice > 0
    ? (((opp.strike - opp.underlyingPrice) / opp.underlyingPrice) * 100)
    : null;

  const expiryLabel = new Date(opp.expiry + "T00:00:00").toLocaleDateString(undefined, {
    month: "short", day: "numeric",
  });

  const triggerLabel = triggerDate
    ? new Date(triggerDate + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : "—";

  const volOi = opp.volOiRatio;
  const volOiCls =
    (volOi ?? 0) > 1.5 ? "text-emerald-400 font-bold" :
    (volOi ?? 0) > 0.5 ? "text-amber-400" :
    "text-muted-foreground/50";

  const recTarget = opp.recommendedTarget;
  const fullReason = opp.reason ?? "";

  return (
    <Link href={`/opportunities/${opp.id}`} className="block group">
      <div
        className={`
          relative grid items-center border-b border-border/40
          hover:bg-secondary/50 transition-colors cursor-pointer
          ${firedToday ? "bg-primary/5 hover:bg-primary/8" : ""}
        `}
        style={{ gridTemplateColumns: LIST_COLS }}
      >
        {firedToday && (
          <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />
        )}

        {/* Symbol + Logo */}
        <div className="px-2 py-2 flex flex-col min-w-0 gap-0.5">
          <div className="flex items-center gap-1.5">
            <TickerLogo symbol={opp.symbol} />
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold tracking-tight truncate leading-none">{opp.symbol}</span>
                {firedToday && (
                  <span className="text-[8px] font-bold text-primary bg-primary/10 border border-primary/20 px-0.5 rounded-sm shrink-0 leading-none py-0.5">NEW</span>
                )}
              </div>
              <Badge variant={TIER_VARIANT[opp.tier] as any} className="text-[8px] px-1 py-0 mt-0.5 w-fit leading-none">
                {TIER_LABEL[opp.tier] ?? opp.tier}
              </Badge>
            </div>
          </div>
        </div>

        {/* Conviction */}
        <div className="px-1 py-2 flex items-center justify-center">
          <ConvictionBadge score={opp.convictionScore} />
        </div>

        {/* Why/Reason — 2-line wrap so full text is always visible */}
        <div className="px-2 py-1.5 min-w-0">
          <span
            className="text-[10px] font-mono text-muted-foreground leading-snug line-clamp-2 break-words"
            title={fullReason}
          >
            {fullReason || "—"}
          </span>
        </div>

        {/* Discount % */}
        <div className={`px-1.5 py-2 font-mono text-xs font-bold ${discountCls}`}>
          -{opp.discountPct.toFixed(1)}%
        </div>

        {/* Current Price */}
        <div className="px-1.5 py-2 font-mono text-xs">
          ${opp.currentPrice.toFixed(2)}
        </div>

        {/* Entry Price (trigger price) */}
        <div className="px-1.5 py-2 font-mono text-xs text-muted-foreground">
          {(opp as any).triggerPrice != null
            ? `$${Number((opp as any).triggerPrice).toFixed(2)}`
            : "—"}
        </div>

        {/* Strike / Exp */}
        <div className="px-1.5 py-2 font-mono text-[10px] text-muted-foreground whitespace-nowrap">
          ${opp.strike}C · {expiryLabel}
        </div>

        {/* DTE */}
        <div className={`px-1 py-2 font-mono text-xs text-center ${dteCls}`}>
          {opp.dte}d
        </div>

        {/* % OTM */}
        <div className="px-1.5 py-2 font-mono text-xs text-muted-foreground text-right">
          {otmPct != null ? `${otmPct >= 0 ? "+" : ""}${otmPct.toFixed(1)}%` : "—"}
        </div>

        {/* Vol/OI */}
        <div className={`px-1.5 py-2 font-mono text-xs text-right ${volOiCls}`}>
          {volOi != null ? `${volOi.toFixed(1)}×` : "—"}
        </div>

        {/* Target 1 — Conservative +50% */}
        <div className="px-1.5 py-2">
          <TargetCell price={opp.target1} hit={opp.target1Hit} isRec={recTarget === "conservative"} />
        </div>

        {/* Target 2 — Moderate +100% */}
        <div className="px-1.5 py-2">
          <TargetCell price={opp.target2} hit={opp.target2Hit} isRec={recTarget === "moderate"} />
        </div>

        {/* Target 3 — Aggressive +200% */}
        <div className="px-1.5 py-2">
          <TargetCell price={opp.target3} hit={opp.target3Hit} isRec={recTarget === "aggressive"} />
        </div>

        {/* Triggered */}
        <div className="px-1.5 py-2 text-[10px] font-mono text-right">
          {triggerDate ? (
            <span className={firedToday ? "text-primary font-bold" : "text-muted-foreground"}>
              {firedToday ? "Today" : triggerLabel}
            </span>
          ) : "—"}
        </div>
      </div>
    </Link>
  );
}

// ── Header ────────────────────────────────────────────────────────────────────
export function OpportunityListHeader() {
  const headers: [string, string][] = [
    ["px-2",               "Symbol"],
    ["px-1 text-center",   "Conv"],
    ["px-2",               "Why"],
    ["px-1.5",             "Disc%"],
    ["px-1.5",             "Price"],
    ["px-1.5",             "Entry"],
    ["px-1.5",             "Strike/Exp"],
    ["px-1 text-center",   "DTE"],
    ["px-1.5 text-right",  "OTM"],
    ["px-1.5 text-right",  "Vol/OI"],
    ["px-1.5",             "T1 +50%"],
    ["px-1.5",             "T2 +100%"],
    ["px-1.5",             "T3 +200%"],
    ["px-1.5 text-right",  "Triggered"],
  ];

  return (
    <div
      className="grid items-center border-b border-border bg-secondary/40 sticky top-0 z-10"
      style={{ gridTemplateColumns: LIST_COLS }}
    >
      {headers.map(([cls, label]) => (
        <div key={label} className={`py-1.5 text-[8px] font-mono uppercase tracking-widest text-muted-foreground/50 ${cls}`}>
          {label}
        </div>
      ))}
    </div>
  );
}
