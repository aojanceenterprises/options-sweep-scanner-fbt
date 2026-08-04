import * as React from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import type { DiscountOpportunity } from "@workspace/api-client-react";
import { CheckCircle2, Circle, Star, Zap } from "lucide-react";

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
  extraCount?: number; // additional contracts hidden in best-only mode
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

// ── Ticker Logo ───────────────────────────────────────────────────────────────
const LOGO_COLORS = [
  "bg-blue-600", "bg-orange-500", "bg-emerald-600",
  "bg-purple-600", "bg-red-600",  "bg-cyan-600",
  "bg-yellow-600", "bg-pink-600",
];

function TickerLogo({ symbol, size = 24 }: { symbol: string; size?: number }) {
  const [failed, setFailed] = React.useState(false);
  const colorCls = LOGO_COLORS[symbol.charCodeAt(0) % LOGO_COLORS.length]!;
  const sz = `${size}px`;

  if (failed) {
    return (
      <div
        className={`${colorCls} flex items-center justify-center shrink-0 rounded-sm`}
        style={{ width: sz, height: sz }}
      >
        <span className="text-[10px] font-black text-white leading-none">{symbol[0]}</span>
      </div>
    );
  }
  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}?format=png`}
      alt={symbol}
      width={size}
      height={size}
      className="rounded-sm object-contain shrink-0 bg-white/5"
      style={{ width: sz, height: sz }}
      onError={() => setFailed(true)}
    />
  );
}

// ── Conviction Badge ──────────────────────────────────────────────────────────
function ConvictionBadge({ score, size = "sm" }: { score: number | null | undefined; size?: "sm" | "lg" }) {
  if (score == null) return <span className="text-muted-foreground font-mono text-xs">—</span>;
  const cls =
    score >= 70 ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40" :
    score >= 50 ? "bg-amber-500/20  text-amber-400  border-amber-500/40"  :
    score >= 35 ? "bg-orange-500/20 text-orange-400 border-orange-500/40" :
                  "bg-secondary     text-muted-foreground border-border";
  if (size === "lg") {
    return (
      <span className={`inline-flex items-center justify-center w-12 h-8 text-sm font-mono font-bold border rounded-sm ${cls}`}>
        {score}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center justify-center w-9 h-6 text-xs font-mono font-bold border rounded-sm ${cls}`}>
      {score}
    </span>
  );
}

// ── Target Cell ───────────────────────────────────────────────────────────────
function TargetCell({
  price, hit, isRec, compact = false
}: { price: number | null | undefined; hit: boolean | null | undefined; isRec?: boolean; compact?: boolean }) {
  if (!price) return <span className="text-muted-foreground/40 font-mono text-xs">—</span>;
  return (
    <span className={`flex items-center gap-0.5 font-mono text-xs whitespace-nowrap ${hit ? "text-emerald-400 font-bold" : "text-muted-foreground"}`}>
      {hit
        ? <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-400" />
        : <Circle className="w-3 h-3 shrink-0 text-muted-foreground/25" />}
      ${price.toFixed(2)}
      {isRec && !hit && <Star className="w-2.5 h-2.5 ml-0.5 text-amber-400 fill-amber-400 shrink-0" />}
    </span>
  );
}

// ── Period status calculator ──────────────────────────────────────────────────
export function computePeriodStatus(
  tier: string,
  dte: number | null | undefined,
  triggerDate: string | null,
  expiry?: string | null,   // option expiry date (YYYY-MM-DD) — enables remaining-DTE awareness (#1)
): 'open' | 'closing' | 'expired' | null {
  if (!triggerDate || dte == null) return null;

  const now = new Date(); now.setHours(12, 0, 0, 0);

  // If we have the expiry date, compute how many days remain until option expiry.
  // If the option itself is nearly expired, close the entry window immediately —
  // there's no point entering a trade with no time left regardless of the original window.
  if (expiry) {
    const expiryMs = new Date(expiry + "T16:00:00").getTime();
    const remainingDte = Math.round((expiryMs - now.getTime()) / 86400000);
    const minRemaining =
      tier === 'flash'  ? 1 :
      tier === 'bounce' ? 1 :
      tier === 'swing'     ? 3 : 7; // position
    if (remainingDte <= minRemaining) return 'expired';
  }

  // Entry window from trigger date (based on original DTE to preserve original intent)
  const days =
    tier === 'flash'  ? Math.min(2, Math.max(1, Math.round(dte * 0.50))) :
    tier === 'bounce' ? Math.min(3, Math.max(1, Math.round(dte * 0.35))) :
    tier === 'swing'     ? Math.min(10, Math.max(3, Math.round(dte * 0.25))) :
    /* position */         Math.min(21, Math.max(7, Math.round(dte * 0.20)));
  const start = new Date(triggerDate + "T12:00:00");
  const end   = new Date(start.getTime() + days * 86400000);
  const left  = Math.round((end.getTime() - now.getTime()) / 86400000);
  if (now > end) return 'expired';
  if (left <= 1) return 'closing';
  return 'open';
}

// ── Signal name extractor ─────────────────────────────────────────────────────
function extractSignalName(reason: string): string {
  const first = (reason.split(" · ")[0] ?? reason).trim();
  if (/flush/i.test(first))                       return "Flush";
  if (/single.session/i.test(first))              return "Flush";
  if (/pullback/i.test(first))                    return "Pullback";
  if (/stock.drop|gap.down/i.test(first))         return "Gap Down";
  if (/recent.dip/i.test(first))                  return "Dip";
  if (/consolidat/i.test(first))                  return "Coiling";
  if (/recover/i.test(first))                     return "Recovery";
  if (/breakout/i.test(first))                    return "Breakout";
  // fallback: trim to ≤12 chars
  return first.length > 12 ? first.slice(0, 11) + "…" : first;
}

// ── Fire-time formatter ───────────────────────────────────────────────────────
function formatFireTime(scannedAt: string | null | undefined, triggerDate: string | null): string | null {
  if (scannedAt) {
    try {
      const d = new Date(scannedAt);
      const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
      const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/New_York" });
      return `${date} · ${time}`;
    } catch { /* fall through */ }
  }
  if (triggerDate) {
    return new Date(triggerDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return null;
}

// ── Desktop column template ───────────────────────────────────────────────────
// Symbol(8) Conv(3) Signal(10) Disc%(5) Price(5) Entry(5)
// Contract(10) DTE(3) OTM(5) Vol/OI(5) Volume(5) T1(6) T2(6) T3(6) Fired(10)
export const LIST_COLS =
  "8rem 3rem 10rem 5rem 5rem 5rem 10rem 3rem 5rem 5rem 5rem 6rem 6rem 6rem 10rem";

// ── Shared derived values ────────────────────────────────────────────────────
function useDerived(opp: Opp) {
  const triggerDate  = (opp as any).triggerDate as string | null;
  const scannedAt    = (opp as any).scannedAt   as string | null | undefined;
  const todayStr     = new Date().toISOString().slice(0, 10);
  const firedToday   = triggerDate === todayStr;

  const expiryLabel = new Date(opp.expiry + "T00:00:00").toLocaleDateString(undefined, {
    month: "short", day: "numeric",
  });
  const triggerLabel = triggerDate
    ? new Date(triggerDate + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })
    : null;

  const signalName   = extractSignalName(opp.reason ?? "");
  const firedLabel   = formatFireTime(scannedAt, triggerDate);
  const periodStatus = computePeriodStatus(opp.tier, opp.dte, triggerDate);

  const otmPct = opp.underlyingPrice > 0
    ? (((opp.strike - opp.underlyingPrice) / opp.underlyingPrice) * 100)
    : null;

  const dteCls =
    (opp.dte ?? 99) <= 5  ? "text-red-400 font-bold" :
    (opp.dte ?? 99) <= 10 ? "text-orange-400 font-bold" :
    (opp.dte ?? 99) <= 20 ? "text-amber-400" :
    "text-muted-foreground";

  const discountCls =
    (opp.discountPct ?? 0) >= 70 ? "text-red-400" :
    (opp.discountPct ?? 0) >= 55 ? "text-orange-400" :
    "text-primary";

  const volOi = opp.volOiRatio;
  const volOiCls =
    (volOi ?? 0) > 1.5 ? "text-emerald-400 font-bold" :
    (volOi ?? 0) > 0.5 ? "text-amber-400" :
    "text-muted-foreground/50";

  return { triggerDate, firedToday, expiryLabel, otmPct, dteCls, discountCls, volOi, volOiCls, signalName, firedLabel, periodStatus };
}

// ── Mobile Card ───────────────────────────────────────────────────────────────
export function MobileOpportunityCard({ opportunity: opp, extraCount = 0 }: OpportunityRowProps) {
  const { triggerDate, firedToday, expiryLabel, otmPct, dteCls, discountCls, volOi, volOiCls, signalName, firedLabel, periodStatus } = useDerived(opp);
  const recTarget = opp.recommendedTarget;
  const triggerPrice = (opp as any).triggerPrice as number | null;

  return (
    <Link href={`/opportunities/${opp.id}`} className="block">
      <div className={`border border-border/60 rounded-sm p-3 hover:bg-secondary/40 transition-colors relative ${firedToday ? "border-primary/40 bg-primary/5" : "bg-card"}`}>
        {firedToday && <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary rounded-l-sm" />}

        {/* Header row: logo + symbol + tier + conviction */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <TickerLogo symbol={opp.symbol} size={28} />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-tight">{opp.symbol}</span>
                {firedToday && (
                  <span className="text-[8px] font-bold text-primary bg-primary/10 border border-primary/20 px-1 rounded-sm leading-none py-0.5">NEW</span>
                )}
                {extraCount > 0 && (
                  <span className="text-[8px] font-mono text-muted-foreground/60 border border-border/40 px-1 py-0.5 rounded-sm leading-none">
                    +{extraCount}
                  </span>
                )}
              </div>
              <Badge variant={TIER_VARIANT[opp.tier] as any} className="text-[8px] px-1.5 py-0 mt-0.5 w-fit leading-none">
                {TIER_LABEL[opp.tier] ?? opp.tier}
              </Badge>
            </div>
          </div>
          <ConvictionBadge score={opp.convictionScore} size="lg" />
        </div>

        {/* Signal name — badge color encodes period status */}
        <div className="mb-2">
          <span className={`inline-block text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-sm border mb-1 ${
            periodStatus === 'open'    ? "border-amber-500/50 bg-amber-500/10 text-amber-400" :
            periodStatus === 'closing' ? "border-orange-500/50 bg-orange-500/10 text-orange-400" :
            periodStatus === 'expired' ? "border-border/40 bg-secondary/60 text-muted-foreground/50 line-through" :
            "border-primary/30 bg-primary/8 text-primary/80"
          }`}>
            {signalName}
          </span>
          {opp.reason && (
            <p className="text-[10px] font-mono text-muted-foreground leading-snug">{opp.reason}</p>
          )}
        </div>

        {/* Price row */}
        <div className="flex items-center gap-3 mb-2 text-sm font-mono">
          <span className={`font-bold text-base ${discountCls}`}>-{opp.discountPct.toFixed(1)}%</span>
          <span className="font-bold">${opp.currentPrice.toFixed(2)}</span>
          {triggerPrice != null && (
            <span className="text-muted-foreground text-xs">entry ${triggerPrice.toFixed(2)}</span>
          )}
          {volOi != null && (
            <span className={`text-xs ${volOiCls}`}>{volOi.toFixed(1)}× vol/OI</span>
          )}
          {(opp as any).dayVolume > 0 && (
            <span className="text-xs text-muted-foreground">
              {(opp as any).dayVolume >= 1_000
                ? `${((opp as any).dayVolume / 1_000).toFixed(1)}k vol`
                : `${(opp as any).dayVolume} vol`}
            </span>
          )}
        </div>

        {/* Contract row */}
        <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground mb-2">
          <span className="text-foreground font-bold">${opp.strike} Call</span>
          <span>{expiryLabel}</span>
          <span className={dteCls}>{opp.dte}d</span>
          {otmPct != null && <span>{otmPct >= 0 ? "+" : ""}{otmPct.toFixed(1)}% OTM</span>}
        </div>

        {/* Targets row */}
        <div className="flex items-center gap-4 pt-2 border-t border-border/40">
          <div className="flex flex-col">
            <span className="text-[8px] font-mono text-muted-foreground/50 uppercase mb-0.5">T1 +50%</span>
            <TargetCell price={opp.target1} hit={opp.target1Hit} isRec={recTarget === "conservative"} />
          </div>
          <div className="flex flex-col">
            <span className="text-[8px] font-mono text-muted-foreground/50 uppercase mb-0.5">T2 +100%</span>
            <TargetCell price={opp.target2} hit={opp.target2Hit} isRec={recTarget === "moderate"} />
          </div>
          <div className="flex flex-col">
            <span className="text-[8px] font-mono text-muted-foreground/50 uppercase mb-0.5">T3 +200%</span>
            <TargetCell price={opp.target3} hit={opp.target3Hit} isRec={recTarget === "aggressive"} />
          </div>
          {firedLabel && (
            <div className="flex flex-col ml-auto">
              <span className="text-[8px] font-mono text-muted-foreground/50 uppercase mb-0.5">Fired (ET)</span>
              <span className={`text-[10px] font-mono leading-tight ${firedToday ? "text-primary font-bold" : "text-muted-foreground"}`}>
                {firedLabel}
              </span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

// ── Desktop Row ───────────────────────────────────────────────────────────────
export function OpportunityRow({ opportunity: opp, extraCount = 0 }: OpportunityRowProps) {
  const { triggerDate, firedToday, expiryLabel, otmPct, dteCls, discountCls, volOi, volOiCls, signalName, firedLabel, periodStatus } = useDerived(opp);
  const recTarget = opp.recommendedTarget;
  const fullReason = opp.reason ?? "";

  return (
    <Link href={`/opportunities/${opp.id}`} className="block group">
      <div
        className={`
          relative grid items-center border-b transition-colors cursor-pointer
          ${periodStatus === 'expired'
            ? "bg-red-950/20 border-red-900/30 opacity-50 hover:opacity-70 grayscale-[40%]"
            : `border-border/40 hover:bg-secondary/50 ${firedToday ? "bg-primary/5 hover:bg-primary/8" : ""}`
          }
        `}
        style={{ gridTemplateColumns: LIST_COLS }}
      >
        {firedToday && (
          <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />
        )}

        {/* Symbol + Logo */}
        <div className="px-3 py-3.5 flex items-center gap-2 min-w-0">
          <TickerLogo symbol={opp.symbol} size={22} />
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-sm font-bold tracking-tight leading-none">{opp.symbol}</span>
              {firedToday && <Zap className="w-3 h-3 text-primary shrink-0" />}
            </div>
            <div className="flex items-center gap-1 mt-1">
              <Badge variant={TIER_VARIANT[opp.tier] as any} className="text-[8px] px-1 py-0 w-fit leading-none">
                {TIER_LABEL[opp.tier] ?? opp.tier}
              </Badge>
              {extraCount > 0 && (
                <span className="text-[8px] font-mono text-muted-foreground/50 border border-border/40 px-1 rounded-sm leading-none py-0.5">
                  +{extraCount}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Conviction */}
        <div className="px-1 py-3.5 flex items-center justify-center">
          <ConvictionBadge score={opp.convictionScore} />
        </div>

        {/* Signal — badge color encodes period status; full reason in tooltip */}
        <div className="px-2 py-3 min-w-0" title={
          fullReason
            ? `${fullReason}${periodStatus ? ` · Window: ${periodStatus}` : ''}`
            : undefined
        }>
          <span className={`inline-block text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-sm border whitespace-nowrap truncate max-w-full ${
            periodStatus === 'open'    ? "border-amber-500/50 bg-amber-500/10 text-amber-400" :
            periodStatus === 'closing' ? "border-orange-500/50 bg-orange-500/10 text-orange-400" :
            periodStatus === 'expired' ? "border-border/40 bg-secondary/60 text-muted-foreground/50 line-through" :
            "border-primary/30 bg-primary/8 text-primary/80"
          }`}>
            {signalName || "—"}
          </span>
        </div>

        {/* Discount % */}
        <div className={`px-2 py-3.5 font-mono text-xs font-bold ${discountCls}`}>
          -{opp.discountPct.toFixed(1)}%
        </div>

        {/* Current Price */}
        <div className="px-2 py-3.5 font-mono text-xs font-medium">
          ${opp.currentPrice.toFixed(2)}
        </div>

        {/* Entry Price */}
        <div className="px-2 py-3.5 font-mono text-xs text-muted-foreground">
          {(opp as any).triggerPrice != null
            ? `${Number((opp as any).triggerPrice).toFixed(2)}`
            : "—"}
        </div>

        {/* Contract — two-line: Strike / Expiry */}
        <div className="px-2 py-3 min-w-0">
          <div className="font-mono font-bold text-xs text-foreground leading-tight">
            ${opp.strike} Call
          </div>
          <div className="font-mono text-[10px] text-muted-foreground mt-0.5">
            {expiryLabel}
          </div>
        </div>

        {/* DTE */}
        <div className={`px-1 py-3.5 font-mono text-xs text-center font-bold ${dteCls}`}>
          {opp.dte}d
        </div>

        {/* % OTM */}
        <div className="px-1.5 py-3.5 font-mono text-xs text-muted-foreground text-right">
          {otmPct != null ? `${otmPct >= 0 ? "+" : ""}${otmPct.toFixed(1)}%` : "—"}
        </div>

        {/* Vol/OI */}
        <div className={`px-2 py-3.5 font-mono text-xs text-right ${volOiCls}`}>
          {volOi != null ? `${volOi.toFixed(1)}×` : "—"}
        </div>

        {/* Day Volume */}
        <div className="px-2 py-3.5 font-mono text-xs text-right text-muted-foreground">
          {(opp as any).dayVolume != null && (opp as any).dayVolume > 0
            ? (opp as any).dayVolume >= 1_000_000
              ? `${((opp as any).dayVolume / 1_000_000).toFixed(1)}M`
              : (opp as any).dayVolume >= 1_000
              ? `${((opp as any).dayVolume / 1_000).toFixed(1)}k`
              : String((opp as any).dayVolume)
            : "—"}
        </div>

        {/* T1 */}
        <div className="px-2 py-3.5">
          <TargetCell price={opp.target1} hit={opp.target1Hit} isRec={recTarget === "conservative"} />
        </div>

        {/* T2 */}
        <div className="px-2 py-3.5">
          <TargetCell price={opp.target2} hit={opp.target2Hit} isRec={recTarget === "moderate"} />
        </div>

        {/* T3 */}
        <div className="px-2 py-3.5">
          <TargetCell price={opp.target3} hit={opp.target3Hit} isRec={recTarget === "aggressive"} />
        </div>

        {/* Fired — date + time */}
        <div className="px-2 py-3.5 min-w-0">
          {firedLabel ? (
            <span className={`text-[10px] font-mono leading-tight ${firedToday ? "text-primary font-bold" : "text-muted-foreground"}`}>
              {firedLabel}
            </span>
          ) : <span className="text-muted-foreground/30 text-[10px] font-mono">—</span>}
        </div>
      </div>
    </Link>
  );
}

// ── Desktop Header ────────────────────────────────────────────────────────────
export function OpportunityListHeader() {
  const headers: [string, string][] = [
    ["px-3",               "Symbol"],
    ["px-1 text-center",   "Conv"],
    ["px-2",               "Signal"],
    ["px-2",               "Disc%"],
    ["px-2",               "Price"],
    ["px-2",               "Entry"],
    ["px-2",               "Contract"],
    ["px-1 text-center",   "DTE"],
    ["px-1.5 text-right",  "OTM"],
    ["px-2 text-right",    "Vol/OI"],
    ["px-2 text-right",    "Volume"],
    ["px-2",               "T1 +50%"],
    ["px-2",               "T2 +100%"],
    ["px-2",               "T3 +200%"],
    ["px-2",               "Fired (ET)"],
  ];

  return (
    <div
      className="grid items-center border-b border-border bg-secondary/60 sticky top-0 z-10"
      style={{ gridTemplateColumns: LIST_COLS }}
    >
      {headers.map(([cls, label]) => (
        <div key={label} className={`py-2 text-[9px] font-mono uppercase tracking-widest text-muted-foreground/60 ${cls}`}>
          {label}
        </div>
      ))}
    </div>
  );
}
