import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { Loader2, Zap, ArrowLeft } from "lucide-react";
import { useListDiscountOpportunities } from "@workspace/api-client-react";
import { OpportunityCard } from "@/components/opportunity-card";
import { FlashWindowChart, type MarketPulse, type SymbolPulse } from "@/components/flush-channel-chart";

function symBadge(sym: string) {
  return sym === "SPY"
    ? "text-amber-400 border-amber-500/30 bg-amber-500/8"
    : "text-sky-400 border-sky-500/30 bg-sky-500/8";
}

// ── Pinned dip status ──────────────────────────────────────────────────────────
function DipStatusStrip({ pulse }: { pulse: MarketPulse | null }) {
  const cells = [pulse?.spy, pulse?.qqq].filter(Boolean) as SymbolPulse[];
  const anyIn   = cells.some((c) => c.recentBigDrop);
  const anyTrig = cells.some((c) => !c.recentBigDrop && c.intradayFlush);
  return (
    <div className={`sticky top-0 z-20 border-b backdrop-blur-md ${
      anyIn ? "border-emerald-500/30 bg-emerald-950/40" : anyTrig ? "border-emerald-500/20 bg-background/85" : "border-white/8 bg-background/85"
    }`}>
      <div className="max-w-6xl mx-auto px-5 py-2.5 flex items-center gap-4 flex-wrap">
        <span className="text-[10px] font-mono font-black tracking-widest text-muted-foreground/50">HUNTING THE DIP</span>
        {cells.map((c) => {
          const inFlush = c.recentBigDrop;
          const trig    = !inFlush && c.intradayFlush;
          return (
            <span key={c.symbol} className="inline-flex items-center gap-1.5">
              <span className={`text-[10px] font-mono font-black px-1 py-px border ${symBadge(c.symbol)}`}>{c.symbol}</span>
              {inFlush ? (
                <span className="text-[10px] font-mono font-black text-emerald-400 inline-flex items-center gap-1">
                  <span className="relative flex w-1.5 h-1.5">
                    <span className="dhf-pulse-ring absolute inline-flex w-full h-full rounded-full bg-emerald-500/50" />
                    <span className="relative inline-flex w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  </span>
                  ⚡ IN FLUSH ZONE
                </span>
              ) : trig ? (
                <span className="text-[10px] font-mono font-bold text-emerald-400/80">⚡ TRIGGER FIRED</span>
              ) : (
                <span className="text-[10px] font-mono text-muted-foreground/40">
                  WATCHING · {Math.abs(c.pctBelowHigh).toFixed(1)}% off high
                </span>
              )}
            </span>
          );
        })}
        <span className="ml-auto text-[9px] font-mono text-muted-foreground/30 hidden sm:block">
          {anyIn ? "DISCOUNT ZONE ACTIVE — DEALS ARE LIVE" : "DEALS UNLOCK WHEN THE FLUSH HITS"}
        </span>
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function FlushDiscounts() {
  const [pulse, setPulse] = useState<MarketPulse | null>(null);
  const [pulseLoading, setPulseLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/discount-options/market-pulse`);
      if (res.ok) {
        const p = await res.json();
        if (p && (p.spy || p.qqq)) setPulse(p);
      }
    } catch { /* keep last data */ }
    setPulseLoading(false);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  // Curated SPY/QQQ setups from the real scanner (same cards + charts as Opportunities).
  // Hard gate: only show deals for an index that is CURRENTLY flushing —
  // confirmed flush (recentBigDrop) OR intraday trigger (intradayFlush), the
  // same conditions the scanner requires to produce them. Stale rows never
  // appear while the market is back at highs.
  const { data: opps, isLoading: oppsLoading } = useListDiscountOpportunities({});
  const cells  = [pulse?.spy, pulse?.qqq].filter(Boolean) as SymbolPulse[];
  const flushingSyms = new Set(cells.filter((c) => c.recentBigDrop || c.intradayFlush).map((c) => c.symbol));
  const indexDeals = (opps ?? []).filter((o) => flushingSyms.has(o.symbol));
  const anyHot = cells.some((c) => c.recentBigDrop || c.intradayFlush);
  const loading = pulseLoading && oppsLoading;

  return (
    <div className="min-h-screen">
      <DipStatusStrip pulse={pulse} />

      <div className="max-w-6xl mx-auto px-5 py-8">
        {/* Header */}
        <div className="mb-6">
          <Link href="/" className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground/70 mb-2 transition-colors">
            <ArrowLeft className="w-3 h-3" /> WAR ROOM
          </Link>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-2">
            <Zap className="w-6 h-6 text-amber-400" /> Flush Discounts
          </h1>
          <p className="text-[11px] font-mono text-muted-foreground/50 mt-1">
            SPY & QQQ discount plays · only when the flush actually hits · no junk in between
          </p>
        </div>

        {/* Same rainbow flush channel as the dashboard — see exactly where we are */}
        {pulse?.spy && (
          <div className="border border-white/8 mb-6 relative overflow-hidden"
            style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.015) 0%, transparent 40%)" }}>
            <FlashWindowChart
              spy={pulse.spy}
              qqq={pulse.qqq}
              flashReady={pulse.flashReady}
              fetchedAt={pulse.fetchedAt}
              showViewDiscountsButton={false}
            />
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24 text-muted-foreground/40">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            <span className="text-[11px] font-mono">READING THE MARKET…</span>
          </div>
        ) : indexDeals.length > 0 ? (
          <>
            <div className="flex items-center gap-2 mb-4">
              <span className="relative flex w-2 h-2">
                <span className="dhf-pulse-ring absolute inline-flex w-full h-full rounded-full bg-emerald-500/50" />
                <span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-500" />
              </span>
              <span className="text-[11px] font-mono font-black tracking-widest text-emerald-400">
                {indexDeals.length} LIVE FLUSH DISCOUNT{indexDeals.length === 1 ? "" : "S"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {indexDeals.map((opp, i) => (
                <OpportunityCard key={opp.id} opportunity={opp} delay={Math.min(i * 50, 400)} />
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-5">
            {/* Standby — the honest state. No deals until the flush hits. */}
            <div className="border border-white/8 px-6 py-8 text-center relative overflow-hidden"
              style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(245,158,11,0.05) 0%, transparent 60%)" }}>
              <p className="text-lg font-black tracking-tight mb-1">
                {anyHot ? "Trigger fired — scanning for deals…" : "No flush, no deals."}
              </p>
              <p className="text-[11px] font-mono text-muted-foreground/45 max-w-lg mx-auto">
                {anyHot
                  ? "The intraday trigger fired. The scanner is hunting the chain — discount setups land here the moment they qualify."
                  : "SPY and QQQ aren't in the discount zone yet. When they flush, real setups appear here automatically — with charts, targets, and entry windows. That's the whole point: we only buy when it's actually on sale."}
              </p>
            </div>
                        <p className="text-[9px] font-mono text-muted-foreground/25 text-center">
              CHECKS EVERY MINUTE · SCANNER RUNS EVERY 15 MIN DURING MARKET HOURS
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
