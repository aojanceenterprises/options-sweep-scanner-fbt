// ── Flush Channel Chart ─────────────────────────────────────────────────────────
// Shared between the Dashboard (Flush Discount Hunter card) and the /flush page.
// Rainbow heat channel over 30-min bars: crimson at the highs (expensive),
// cooling into the emerald flush zone below the −1.25% intraday trigger.

import { useState, useId } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea, ReferenceDot } from "recharts";

export interface SymbolPulse {
  symbol: string;
  currentPrice: number;
  change1d: number;
  high20d: number;
  pctBelowHigh: number;
  recentBigDrop: boolean;
  intradayFlush: boolean;
  pctBelowIntradayHigh: number;
  trend: "up" | "flat" | "down";
  bars: Array<{ date: string; close: number }>;
  intradayBars: Array<{ t: number; close: number }>;
}

export interface MarketPulse {
  flashReady: boolean;
  spy: SymbolPulse | null;
  qqq: SymbolPulse | null;
  fetchedAt: string;
}

// Intraday flush channel — 30m bars, rolling intraday high.
// dipPct = 0 when AT the high, goes negative as price falls.
// −1.25% crosses the intraday flush threshold (trigger-happy early signal).
export const INTRADAY_FLUSH_PCT = 1.25;

function buildIntradayChart(bars: Array<{ t: number; close: number }>) {
  type ChartRow = { idx: number; label: string; dipPct: number; inWindow: boolean };
  const rows: ChartRow[] = [];
  let runningHigh = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!;
    // rolling high over trailing ~3 trading days of 30m bars (≈39 bars)
    const lookback = bars.slice(Math.max(0, i - 38), i + 1);
    runningHigh = Math.max(...lookback.map(x => x.close));
    const pctBelow = runningHigh > 0 ? ((runningHigh - b.close) / runningHigh) * 100 : 0;
    // Market times shown in ET regardless of viewer timezone
    const label = new Date(b.t).toLocaleString("en-US", {
      timeZone: "America/New_York", month: "numeric", day: "numeric",
      hour: "numeric", minute: "2-digit",
    });
    rows.push({
      idx: i,
      label: `${label} ET`,
      dipPct: -Math.round(pctBelow * 100) / 100,
      inWindow: pctBelow >= INTRADAY_FLUSH_PCT,
    });
  }

  // Signal bubbles: green = flush entry (discount trigger), red = back at highs
  const buySignals:  Array<{ idx: number; dipPct: number }> = [];
  const sellSignals: Array<{ idx: number; dipPct: number }> = [];
  let wasIn = false, wasDeep = false;
  for (const r of rows) {
    if (r.inWindow && !wasIn) buySignals.push({ idx: r.idx, dipPct: r.dipPct });
    if (r.inWindow) wasDeep = true;
    if (!r.inWindow && r.dipPct >= -0.2 && wasDeep) {
      sellSignals.push({ idx: r.idx, dipPct: r.dipPct });
      wasDeep = false;
    }
    wasIn = r.inWindow;
  }

  return { rows, buySignals, sellSignals };
}

// IndexFlushCard: independent gradient card per index showing its flush status
function IndexFlushCard({
  symbol, pctBelowHigh, inFlush, triggerFired,
}: { symbol: string; pctBelowHigh: number; inFlush: boolean; triggerFired?: boolean }) {
  const progress  = Math.min(100, (pctBelowHigh / 2.0) * 100); // 0=at high, 100=at flush entry
  const distToFlush = Math.max(0, 2.0 - pctBelowHigh);
  const isNear    = !inFlush && (triggerFired || progress >= 65);

  // Card gradient: dims to nothing at top-left, brightens toward flush color at bottom-right
  const cardBg = inFlush
    ? "linear-gradient(135deg, rgba(245,158,11,0.22) 0%, rgba(245,158,11,0.08) 45%, rgba(245,158,11,0.02) 100%)"
    : isNear
      ? "linear-gradient(135deg, rgba(245,158,11,0.08) 0%, rgba(245,158,11,0.02) 50%, transparent 100%)"
      : "linear-gradient(135deg, rgba(255,255,255,0.04) 0%, transparent 70%)";

  // Bar gradient: transparent on left → bright on right
  const barGradient = inFlush
    ? "linear-gradient(90deg, rgba(245,158,11,0.25) 0%, rgba(245,158,11,0.9) 100%)"
    : isNear
      ? "linear-gradient(90deg, rgba(245,158,11,0.08) 0%, rgba(245,158,11,0.55) 100%)"
      : "linear-gradient(90deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.22) 100%)";

  return (
    <div
      className={`relative flex-1 px-4 py-3 border overflow-hidden transition-all ${
        inFlush ? "border-amber-500/45" : isNear ? "border-amber-500/20" : "border-white/7"
      }`}
      style={{ background: cardBg }}
    >
      {/* Ambient corner glow when in flush */}
      {inFlush && (
        <div className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(ellipse at 0% 100%, rgba(245,158,11,0.18) 0%, transparent 70%)" }} />
      )}

      {/* Symbol + badge */}
      <div className="flex items-center justify-between mb-2.5">
        <span className={`text-sm font-black font-mono tracking-widest ${inFlush ? "text-amber-400" : isNear ? "text-amber-500/80" : "text-muted-foreground/50"}`}>
          {symbol}
        </span>
        <span className={`text-[8px] font-mono font-bold tracking-widest px-1.5 py-0.5 border ${
          inFlush  ? "text-amber-400 border-amber-500/40 bg-amber-500/12" :
          isNear   ? "text-amber-500/70 border-amber-500/20 bg-amber-500/5" :
                     "text-muted-foreground/25 border-white/8"
        }`}>
          {inFlush ? "⚡ IN FLUSH" : triggerFired ? "⚡ TRIGGER FIRED" : isNear ? "APPROACHING" : "WATCHING"}
        </span>
      </div>

      {/* Gradient progress bar */}
      <div className="h-1.5 bg-white/5 relative overflow-hidden" style={{ borderRadius: 1 }}>
        <div
          className="absolute inset-y-0 left-0 transition-all duration-700"
          style={{ width: `${inFlush ? 100 : progress}%`, background: barGradient, borderRadius: 1 }}
        />
        {inFlush && (
          <div className="absolute inset-0 animate-pulse opacity-40"
            style={{ background: "linear-gradient(90deg, transparent 60%, rgba(245,158,11,0.6) 100%)" }} />
        )}
      </div>

      {/* Distance label */}
      <div className={`text-[9px] font-mono mt-1.5 tracking-wide ${inFlush ? "text-amber-400/60" : "text-muted-foreground/20"}`}>
        {inFlush ? `${pctBelowHigh.toFixed(1)}% below 20d high` : `↓${distToFlush.toFixed(1)}% to flush`}
      </div>
    </div>
  );
}

export function FlashWindowChart({
  spy, qqq, flashReady, fetchedAt, showViewDiscountsButton = true,
}: { spy: SymbolPulse | null; qqq: SymbolPulse | null; flashReady: boolean; fetchedAt: string; showViewDiscountsButton?: boolean }) {
  const [chartSym, setChartSym] = useState<"SPY" | "QQQ">("SPY");
  // Per-instance SVG ids — this chart renders on both the dashboard and /flush,
  // so document-global gradient/filter ids would collide.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const idChannel = `grad-channel-${uid}`, idFlushzone = `grad-flushzone-${uid}`,
        idLine = `grad-line-${uid}`, idGlow = `bubble-glow-${uid}`;
  if (!spy?.bars.length) return null;

  const active = chartSym === "QQQ" && qqq ? qqq : spy;
  const hasIntraday = (active.intradayBars?.length ?? 0) >= 10;
  let intradaySource = hasIntraday ? active.intradayBars : [];
  // Append live price as final point so the channel reflects right now
  if (hasIntraday && active.currentPrice > 0 &&
      active.currentPrice !== active.intradayBars.at(-1)!.close) {
    intradaySource = [...intradaySource, { t: Date.now(), close: active.currentPrice }];
  }
  const { rows, buySignals, sellSignals } = buildIntradayChart(intradaySource);
  const spyIn    = spy.recentBigDrop;
  const qqqIn    = qqq?.recentBigDrop ?? false;
  const spyTrig  = spy.intradayFlush ?? false;
  const qqqTrig  = qqq?.intradayFlush ?? false;
  const anyTrig  = !spyIn && !qqqIn && (spyTrig || qqqTrig);

  return (
    <div>
      {/* ── Headline ── */}
      <div className="px-5 pt-4 pb-3">
        {spyIn && qqqIn ? (
          <div>
            <div className="text-[30px] font-black leading-none tracking-tight text-amber-400">
              ⚡ Both in the flush.
            </div>
            <div className="text-[11px] font-mono text-amber-400/50 mt-1 tracking-wide">
              SPY &amp; QQQ flushed — flash setups active now
            </div>
          </div>
        ) : spyIn ? (
          <div>
            <div className="text-[30px] font-black leading-none tracking-tight text-amber-400">
              ⚡ SPY in the flush.
            </div>
            <div className="text-[11px] font-mono text-amber-400/40 mt-1 tracking-wide">
              <span className="text-muted-foreground/35">QQQ still watching —</span> SPY setups active
            </div>
          </div>
        ) : qqqIn ? (
          <div>
            <div className="text-[30px] font-black leading-none tracking-tight text-amber-400">
              ⚡ QQQ in the flush.
            </div>
            <div className="text-[11px] font-mono text-amber-400/40 mt-1 tracking-wide">
              <span className="text-muted-foreground/35">SPY still watching —</span> QQQ setups active
            </div>
          </div>
        ) : anyTrig ? (
          <div>
            <div className="text-[30px] font-black leading-none tracking-tight text-emerald-400">
              ⚡ Flush trigger fired.
            </div>
            <div className="text-[11px] font-mono text-emerald-400/50 mt-1 tracking-wide">
              {spyTrig && qqqTrig ? "SPY & QQQ" : spyTrig ? "SPY" : "QQQ"} dipped ≥{INTRADAY_FLUSH_PCT}% intraday — smart system confirming it's a real discount zone
            </div>
          </div>
        ) : (
          <div>
            <div className="text-[30px] font-black leading-none tracking-tight">
              Hunting the dip.
            </div>
            <div className="text-[11px] font-mono text-muted-foreground/35 mt-1 tracking-wide">
              watching <span className="text-amber-400/70 font-bold">SPY</span> &amp; <span className="text-amber-400/70 font-bold">QQQ</span> independently
            </div>
          </div>
        )}
      </div>

      {/* ── Index cards — side by side, each independent ── */}
      <div className="flex gap-px px-5 pb-4">
        <IndexFlushCard
          symbol="SPY"
          pctBelowHigh={spy.pctBelowHigh}
          inFlush={spyIn}
          triggerFired={spyTrig}
        />
        <IndexFlushCard
          symbol="QQQ"
          pctBelowHigh={qqq?.pctBelowHigh ?? 0}
          inFlush={qqqIn}
          triggerFired={qqqTrig}
        />
      </div>

      {/* ── FLUSH CHANNEL — 30-min bars, rainbow heat band ── */}
      {/* dipPct = 0 at intraday high, negative as it falls. −1.25% = flush trigger. */}
      {/* The band burns hottest at the highs (expensive) and cools into the flush. */}
      <div className="px-5 pb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* SPY / QQQ toggle */}
          <div className="flex border border-white/10">
            {(["SPY", "QQQ"] as const).map((s) => {
              const isActive = chartSym === s;
              const sIn   = s === "SPY" ? spyIn : qqqIn;
              const sTrig = s === "SPY" ? spyTrig : qqqTrig;
              return (
                <button
                  key={s}
                  onClick={() => setChartSym(s)}
                  className={`px-3 py-1 text-[10px] font-mono font-black tracking-widest transition-colors ${
                    isActive
                      ? "bg-amber-500/15 text-amber-400 border-amber-500/40"
                      : "text-muted-foreground/35 hover:text-muted-foreground/70"
                  }`}
                  style={isActive ? { boxShadow: "inset 0 -2px 0 rgba(245,158,11,0.8)" } : undefined}
                >
                  {s}
                  {(sIn || sTrig) && <span className="ml-1 text-emerald-400">⚡</span>}
                </button>
              );
            })}
          </div>
          <span className="text-[9px] font-mono text-muted-foreground/25 tracking-widest hidden sm:inline">30-MIN FLUSH CHANNEL · LAST ~10 SESSIONS</span>
        </div>
        <span className="text-[9px] font-mono text-amber-500/40 tracking-widest">TRIGGER ↓{INTRADAY_FLUSH_PCT}%</span>
      </div>
      {!hasIntraday ? (
        <div className="h-[100px] mx-5 mb-3 border border-white/6 flex items-center justify-center">
          <span className="text-[10px] font-mono text-muted-foreground/30 tracking-widest">INTRADAY DATA UNAVAILABLE — RETRYING ON NEXT REFRESH</span>
        </div>
      ) : (
      <div className="h-[190px] relative">
        {/* Ambient edge vignette so the band melts into the card */}
        <div className="pointer-events-none absolute inset-0 z-10"
          style={{ background: "linear-gradient(90deg, rgba(0,0,0,0.55) 0%, transparent 6%, transparent 94%, rgba(0,0,0,0.55) 100%)" }} />
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 6, right: 0, left: 0, bottom: 2 }}>
            <defs>
              {/* Rainbow heat channel: crimson at highs → orange → amber → fade */}
              <linearGradient id={idChannel} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="#7f1d1d" stopOpacity={0.85} />
                <stop offset="14%"  stopColor="#dc2626" stopOpacity={0.75} />
                <stop offset="32%"  stopColor="#ea580c" stopOpacity={0.62} />
                <stop offset="52%"  stopColor="#f59e0b" stopOpacity={0.48} />
                <stop offset="74%"  stopColor="#eab308" stopOpacity={0.30} />
                <stop offset="100%" stopColor="#eab308" stopOpacity={0.06} />
              </linearGradient>
              {/* Flush zone: emerald glow that dims with depth */}
              <linearGradient id={idFlushzone} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="#10b981" stopOpacity={0.30} />
                <stop offset="45%"  stopColor="#059669" stopOpacity={0.14} />
                <stop offset="100%" stopColor="#022c22" stopOpacity={0.02} />
              </linearGradient>
              {/* Soft white under-line fill */}
              <linearGradient id={idLine} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="#ffffff" stopOpacity={0.05} />
                <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
              </linearGradient>
              {/* Glow filter for signal bubbles */}
              <filter id={idGlow} x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" /><feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Heat band: at-highs zone burns red→amber down to the trigger */}
            <ReferenceArea y1={-INTRADAY_FLUSH_PCT} y2={0.6} fill={`url(#${idChannel})`} stroke="none" ifOverflow="hidden" />
            {/* Flush zone: emerald glow below the trigger */}
            <ReferenceArea y1={-8} y2={-INTRADAY_FLUSH_PCT} fill={`url(#${idFlushzone})`} stroke="none" ifOverflow="hidden" />

            {/* Trigger line */}
            <ReferenceLine
              y={-INTRADAY_FLUSH_PCT}
              stroke="rgba(16,185,129,0.6)"
              strokeDasharray="6 4"
              label={{
                value: "⚡ FLUSH TRIGGER",
                position: "insideBottomRight",
                style: { fontSize: 8, fontFamily: "monospace", fill: "rgba(16,185,129,0.8)", fontWeight: "bold", letterSpacing: "0.1em" },
              }}
            />
            <ReferenceLine
              y={0}
              stroke="rgba(220,38,38,0.35)"
              strokeDasharray="2 4"
              label={{
                value: "AT HIGHS · EXPENSIVE",
                position: "insideTopRight",
                style: { fontSize: 8, fontFamily: "monospace", fill: "rgba(248,113,113,0.55)", letterSpacing: "0.1em" },
              }}
            />

            {/* Price line — white, cuts through the heat band */}
            <Area
              type="monotone"
              dataKey="dipPct"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth={1.6}
              fill={`url(#${idLine})`}
              dot={false}
              isAnimationActive={false}
            />

            {/* Signal bubbles: green = flush trigger fired, red = back at highs */}
            {buySignals.map((s, i) => (
              <ReferenceDot key={`b${i}`} x={s.idx} y={s.dipPct} r={6}
                fill="#10b981" fillOpacity={0.9} stroke="#022c22" strokeWidth={1.5}
                ifOverflow="hidden" style={{ filter: `url(#${idGlow})` }}
                label={{ value: "⚡", position: "center", style: { fontSize: 7 } }} />
            ))}
            {sellSignals.map((s, i) => (
              <ReferenceDot key={`s${i}`} x={s.idx} y={s.dipPct} r={5}
                fill="#ef4444" fillOpacity={0.85} stroke="#450a0a" strokeWidth={1.5}
                ifOverflow="hidden" style={{ filter: `url(#${idGlow})` }} />
            ))}

            <XAxis dataKey="idx" type="number" domain={["dataMin", "dataMax"]} hide />
            <YAxis hide domain={["dataMin", 0.6]} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload.find(p => p.dataKey === "dipPct")?.payload as
                  { label: string; dipPct: number; inWindow: boolean } | undefined;
                if (!d) return null;
                const pct = -d.dipPct;
                return (
                  <div className="bg-background/95 border border-border/50 px-2.5 py-1.5 text-[10px] font-mono shadow-lg">
                    <div className="text-muted-foreground/50 mb-0.5">{d.label}</div>
                    <div className={d.inWindow ? "text-emerald-400" : "text-red-400/60"}>
                      {pct.toFixed(2)}% below intraday high{d.inWindow ? "" : " · elevated"}
                    </div>
                    {d.inWindow && <div className="text-emerald-400 font-bold mt-0.5">⚡ FLUSH ZONE</div>}
                  </div>
                );
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      )}

      {/* ── Footer ── */}
      <div className="flex items-center gap-4 px-5 py-2.5 border-t border-border/10">
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-2 rounded-sm" style={{ background: "rgba(239,68,68,0.25)" }} />
          <span className="text-[9px] font-mono text-muted-foreground/20 tracking-widest">AT HIGHS</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-2 rounded-sm" style={{ background: "rgba(34,197,94,0.30)" }} />
          <span className="text-[9px] font-mono text-muted-foreground/20 tracking-widest">FLUSH ZONE</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg width="18" height="5" viewBox="0 0 18 5">
            <line x1="0" y1="2.5" x2="18" y2="2.5" stroke="rgba(34,197,94,0.55)" strokeWidth="1.5" strokeDasharray="5 3" />
          </svg>
          <span className="text-[9px] font-mono text-muted-foreground/20 tracking-widest">FLUSH TRIGGER · 30-MIN {chartSym}</span>
        </div>
        {showViewDiscountsButton && (
          <div className="ml-auto">
            <Link href="/flush">
              <button className="flex items-center gap-1.5 text-[10px] font-mono font-bold tracking-widest text-amber-400/80 hover:text-amber-400 border border-amber-500/25 hover:border-amber-500/50 px-3 py-1.5 transition-colors bg-amber-500/5 hover:bg-amber-500/10">
                VIEW FLUSH DISCOUNTS · SPY &amp; QQQ <ArrowRight className="w-3 h-3" />
              </button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
