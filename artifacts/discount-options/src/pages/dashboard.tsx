import * as React from "react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useGetDiscountDashboard, getGetDiscountDashboardQueryKey } from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { OpportunityCard } from "@/components/opportunity-card";
import { Loader2, Zap, ArrowRight, TrendingDown, Search, Brain, RefreshCw, ChevronDown, ChevronUp, CheckCircle2, TrendingUp, Minus } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea, ReferenceDot } from "recharts";

import { useTriggerDiscountScan, getListDiscountOpportunitiesQueryKey } from "@workspace/api-client-react";

const ADMIN_KEY = "bdt_do_admin_secret";
const BASE_URL  = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// VITE_ADMIN_KEY is set in the build environment — auto-unlocks admin mode
// without requiring manual key entry. Falls back to localStorage for manual override.
const VITE_ADMIN = import.meta.env.VITE_ADMIN_KEY as string | undefined;

function useAdminSecret() {
  const [secret, setSecretState] = useState<string | null>(
    () => VITE_ADMIN ?? localStorage.getItem(ADMIN_KEY)
  );
  const set = useCallback((s: string) => {
    localStorage.setItem(ADMIN_KEY, s);
    setSecretState(s);
  }, []);
  const clear = useCallback(() => {
    localStorage.removeItem(ADMIN_KEY);
    // Fall back to VITE key rather than going fully dark
    setSecretState(VITE_ADMIN ?? null);
  }, []);
  return { secret, set, clear };
}

function useAdminInsights(secret: string | null, forceRefresh = false) {
  return useQuery({
    queryKey: ["discount-ai-insights-admin", secret, forceRefresh],
    queryFn: async () => {
      const url = `${BASE_URL}/api/discount-options/ai-insights${forceRefresh ? "?refresh=true" : ""}`;
      const res = await fetch(url, {
        headers: secret ? { "x-bdt-admin": secret } : {},
      });
      if (!res.ok) throw new Error("Failed to fetch insights");
      return res.json() as Promise<any>;
    },
    staleTime: 6 * 60 * 60 * 1000,
    refetchInterval: 6 * 60 * 60 * 1000,
    retry: false,
  });
}

// ── AI Insights card ──────────────────────────────────────────────────────────
function InsightsCard({ topDeals = [] }: { topDeals?: any[] }) {
  const { secret, set: setSecret, clear: clearSecret } = useAdminSecret();
  const [expanded, setExpanded]       = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [unlocking, setUnlocking]     = useState(false);
  const [unlockInput, setUnlockInput] = useState("");
  const [unlockErr, setUnlockErr]     = useState("");
  const clickCountRef = useRef(0);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();

  const { data: insightsData, isLoading } = useAdminInsights(secret);

  const isAdmin    = !!insightsData && !(insightsData as any).adminOnly;
  const insights   = isAdmin ? (insightsData as any).insights   as string[] : [];
  const stats      = isAdmin ? (insightsData as any).stats      as any       : null;
  const genAt      = isAdmin ? (insightsData as any).generatedAt as string   : null;
  const cached     = isAdmin ? (insightsData as any).cached     as boolean   : false;
  const dataWarning= isAdmin ? (insightsData as any).dataWarning as string | null : null;
  const coveragePct = stats?.trackingCoveragePct ?? 0;

  // Triple-click the brain icon to open the admin unlock dialog
  const handleBrainClick = () => {
    clickCountRef.current += 1;
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => { clickCountRef.current = 0; }, 600);
    if (clickCountRef.current >= 3) {
      clickCountRef.current = 0;
      if (secret) { clearSecret(); } else { setUnlocking(true); setUnlockErr(""); }
    }
  };

  const handleUnlock = () => {
    if (!unlockInput.trim()) { setUnlockErr("Enter the admin key."); return; }
    setSecret(unlockInput.trim());
    setUnlocking(false);
    setUnlockInput("");
    queryClient.invalidateQueries({ queryKey: ["discount-ai-insights-admin"] });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const url = `${BASE_URL}/api/discount-options/ai-insights?refresh=true`;
      await fetch(url, { headers: secret ? { "x-bdt-admin": secret } : {} });
      queryClient.invalidateQueries({ queryKey: ["discount-ai-insights-admin"] });
    } finally {
      setRefreshing(false);
    }
  };

  // ── Public (non-admin) view ────────────────────────────────────────────────
  const MARQUEE_TICKERS = [
    "AAPL","NVDA","TSLA","MSFT","AMZN","META","GOOGL","AMD","PLTR","SMCI",
    "MSTR","COIN","SPY","QQQ","TQQQ","SOXL","TSLL","MSOS","GLD","SLV",
    "NFLX","UBER","CRM","SNOW","SHOP","CRWD","DKNG","HIMS","ASTS","ZETA",
    "AAPL","NVDA","TSLA","MSFT","AMZN","META","GOOGL","AMD","PLTR","SMCI",
    "MSTR","COIN","SPY","QQQ","TQQQ","SOXL","TSLL","MSOS","GLD","SLV",
    "NFLX","UBER","CRM","SNOW","SHOP","CRWD","DKNG","HIMS","ASTS","ZETA",
  ];

  if (!isAdmin) {
    return (
      <>
        {/* Admin unlock modal */}
        {unlocking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div className="bg-background border border-border rounded-lg p-6 w-80 shadow-2xl">
              <p className="text-sm font-mono font-bold mb-4 text-foreground">Admin Access</p>
              <input
                autoFocus
                type="password"
                placeholder="Admin key"
                value={unlockInput}
                onChange={(e) => setUnlockInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleUnlock(); if (e.key === "Escape") setUnlocking(false); }}
                className="w-full bg-secondary border border-border rounded px-3 py-2 text-sm font-mono mb-2 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {unlockErr && <p className="text-xs text-red-400 mb-2 font-mono">{unlockErr}</p>}
              <div className="flex gap-2 justify-end">
                <Button variant="ghost" size="sm" onClick={() => setUnlocking(false)}>Cancel</Button>
                <Button size="sm" onClick={handleUnlock}>Unlock</Button>
              </div>
            </div>
          </div>
        )}

        <div
          className="relative overflow-hidden border border-primary/30 bg-card"
          style={{ borderLeft: "4px solid hsl(35 90% 50%)" }}
        >
          {/* Decorative background "%" */}
          <div
            className="pointer-events-none absolute -right-4 -top-6 select-none font-black text-primary/5 leading-none dhf-flicker"
            style={{ fontSize: "9rem" }}
          >
            %
          </div>

          {/* Red diagonal slash accent */}
          <div
            className="pointer-events-none absolute top-0 left-0 w-full h-full"
            style={{
              background: "linear-gradient(105deg, transparent 40%, rgba(220,40,40,0.04) 40%, rgba(220,40,40,0.04) 42%, transparent 42%)",
            }}
          />

          {/* Scan line */}
          <div
            className="dhf-scan-line pointer-events-none absolute left-0 w-full h-px"
            style={{ background: "linear-gradient(90deg, transparent, hsl(35 90% 50% / 0.3), transparent)" }}
          />

          {/* Main content */}
          <div className="relative px-5 pt-5 pb-3">
            <div className="flex items-start justify-between gap-4">
              {/* Left: title block */}
              <div>
                <button onClick={handleBrainClick} className="block focus:outline-none text-left">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="font-black text-primary tracking-tight leading-none" style={{ fontSize: "1.45rem" }}>
                      DISCOUNT HUNTER
                    </span>
                    <span className="font-bold text-muted-foreground/60 tracking-widest text-xs font-mono">
                      FORMULA™
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground/50 font-mono mt-1.5 tracking-wide">
                    PROPRIETARY SCORING ENGINE · ACTIVE
                  </p>
                </button>
              </div>

              {/* Right: live status badge */}
              <div className="flex items-center gap-2.5 shrink-0 mt-0.5">
                {/* Pulsing dot */}
                <div className="relative flex items-center justify-center w-3 h-3">
                  <div className="dhf-pulse-ring absolute w-3 h-3 rounded-full bg-emerald-500/40" />
                  <div className="relative w-2 h-2 rounded-full bg-emerald-400" />
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400 tracking-widest">LIVE</span>
              </div>
            </div>

            {/* Stat pills row */}
            <div className="flex items-center gap-3 mt-3 flex-wrap">
              <div className="flex items-center gap-1.5 bg-primary/10 border border-primary/20 px-2.5 py-1">
                <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">WATCHING</span>
                <span className="text-xs font-black font-mono text-primary">137</span>
                <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">TICKERS</span>
              </div>
              <div className="flex items-center gap-1.5 bg-red-500/10 border border-red-500/20 px-2.5 py-1">
                <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">HUNTING</span>
                <span className="text-xs font-black font-mono text-red-400">40%+</span>
                <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">DISCOUNTS</span>
              </div>
              <div className="flex items-center gap-1.5 bg-secondary/80 border border-border/50 px-2.5 py-1">
                <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">REFRESH</span>
                <span className="text-xs font-black font-mono text-foreground/80">30MIN</span>
              </div>
            </div>
          </div>

          {/* Ticker marquee strip */}
          <div
            className="relative mt-1 overflow-hidden border-t border-primary/10"
            style={{ background: "hsl(0 0% 5%)" }}
          >
            <div className="dhf-marquee-track py-1.5">
              {MARQUEE_TICKERS.map((t, i) => (
                <span key={i} className="inline-flex items-center gap-1 mx-3">
                  <span className="text-[10px] font-mono font-bold text-muted-foreground/40 tracking-widest">{t}</span>
                  <span className="text-[10px] font-mono text-primary/30">·</span>
                </span>
              ))}
            </div>
          </div>

          {/* ── View Discounts CTA ── */}
          <div className="flex justify-end px-5 py-2.5 border-t border-primary/10">
            <Link href="/opportunities">
              <button className="flex items-center gap-1.5 text-[10px] font-mono font-bold tracking-widest text-primary/80 hover:text-primary border border-primary/25 hover:border-primary/50 px-3 py-1.5 transition-colors bg-primary/5 hover:bg-primary/10">
                VIEW DISCOUNT STOCKS <ArrowRight className="w-3 h-3" />
              </button>
            </Link>
          </div>

          {/* ── Live Radar Activity Strip ── */}
          {(() => {
            // Derive signal chips from live scan results
            type Deal = { symbol: string; reason?: string; discountPct?: number; volOiRatio?: number; underlyingDropPct?: number; underlyingTrend?: string; underlyingRecentDrop?: boolean; tier?: string };
            const chips: Array<{ text: string; type: "warn" | "fire" | "normal" }> = [];
            for (const d of topDeals as Deal[]) {
              const isWarn = (d.underlyingTrend === "down") || (d.reason?.includes("⚠") ?? false);
              const isFire = (d.volOiRatio ?? 0) >= 1.5 || (d.reason?.includes("🔥") ?? false);
              const type: "warn" | "fire" | "normal" = isWarn ? "warn" : isFire ? "fire" : "normal";
              if (d.reason) chips.push({ text: `${d.symbol} · ${d.reason}`, type });
            }
            if (chips.length === 0) return null;
            // Double for seamless infinite scroll
            const all = [...chips, ...chips, ...chips, ...chips];
            return (
              <div
                className="relative overflow-hidden border-t border-primary/8"
                style={{ background: "hsl(0 0% 3.5%)" }}
              >
                <div className="dhf-marquee-track py-1" style={{ animationDuration: "50s" }}>
                  {all.map((chip, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 mx-5">
                      <span className={`text-[10px] font-mono tracking-wide ${
                        chip.type === "warn"  ? "text-red-400/65" :
                        chip.type === "fire"  ? "text-amber-400/80" :
                                                "text-primary/45"
                      }`}>
                        {chip.text}
                      </span>
                      <span className="text-primary/12 text-[10px]">|</span>
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </>
    );
  }

  // ── Admin view ─────────────────────────────────────────────────────────────
  const learnedWeights  = isAdmin ? (insightsData as any).learnedWeights  as any | null  : null;
  const patterns        = isAdmin ? (insightsData as any).patterns        as any[] : [];
  const isCalibrated    = learnedWeights?.sampleSize >= 20;

  const byTierPat       = patterns.filter((p: any) => p.patternType === "by_tier");
  const byBandPat       = patterns.filter((p: any) => p.patternType === "by_conviction_band");
  const byDepthPat      = patterns.filter((p: any) => p.patternType === "by_discount_depth");
  const byTickerPat     = patterns.filter((p: any) => p.patternType === "by_ticker" && p.sampleSize >= 5)
                                  .sort((a: any, b: any) => b.winRate - a.winRate).slice(0, 6);

  // Weight bars — show effective vs base
  const BASE = { drop: 35, trend: 25, volOi: 25, strike: 15 };
  const wts = isCalibrated ? {
    drop:   learnedWeights.dropMagnitudeWeight,
    trend:  learnedWeights.trendWeight,
    volOi:  learnedWeights.volOiWeight,
    strike: learnedWeights.strikeProximityWeight,
  } : BASE;

  return (
    <div className="border border-primary/30 bg-card" style={{ borderLeft: "4px solid hsl(35 90% 50%)" }}>
      {/* Header bar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border/40">
        <div className="flex items-center gap-3">
          <button onClick={handleBrainClick} title="Triple-click to revoke admin" className="focus:outline-none">
            <Brain className="w-4 h-4 text-primary shrink-0" />
          </button>
          <span className="font-black text-sm font-mono tracking-widest text-foreground">DISCOUNT HUNTER FORMULA™</span>
          <span className={`text-[10px] font-mono px-2 py-0.5 border ${isCalibrated ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" : "text-amber-400 border-amber-500/30 bg-amber-500/10"}`}>
            {isCalibrated ? `SELF-CALIBRATED · ${learnedWeights.sampleSize} SETUPS` : "BASE FORMULA · LEARNING"}
          </span>
          {cached && <span className="text-[10px] font-mono text-muted-foreground/40 border border-border/30 px-1">CACHED</span>}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-muted-foreground/40">
            {genAt ? format(parseISO(genAt), "MMM d h:mma") : ""}
          </span>
          <button onClick={handleRefresh} disabled={refreshing} className="text-muted-foreground/50 hover:text-muted-foreground transition-colors">
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <button onClick={() => setExpanded(!expanded)} className="text-muted-foreground/50 hover:text-muted-foreground transition-colors">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5 space-y-5">
          {/* Data quality warning */}
          {dataWarning && (
            <div className="flex items-start gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/20 text-amber-300/80 text-xs font-mono leading-relaxed">
              <span className="shrink-0 mt-0.5">⚠</span>
              <span>{dataWarning}</span>
            </div>
          )}

          {/* ── Overall stats ── */}
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <StatPill label="Archived" value={stats.totalArchived} />
              <StatPill label="Tracked" value={`${stats.trackedRows} (${coveragePct}%)`}
                color={coveragePct >= 50 ? "text-emerald-400" : coveragePct >= 20 ? "text-amber-400" : "text-red-400/70"} />
              {stats.trackedRows >= 5 && (<>
                <StatPill label="Win rate" value={`${Math.round(stats.winRate * 100)}%`}
                  color={stats.winRate >= 0.4 ? "text-emerald-400" : "text-red-400"} />
                <StatPill label="T1 hit rate" value={`${Math.round(stats.t1HitRate * 100)}%`}
                  color={stats.t1HitRate >= 0.2 ? "text-emerald-400" : "text-muted-foreground"} />
                <StatPill label="Avg peak" value={`${stats.avgPeakReturn >= 0 ? "+" : ""}${stats.avgPeakReturn?.toFixed(1)}%`}
                  color={stats.avgPeakReturn >= 0 ? "text-emerald-400" : "text-red-400"} />
              </>)}
            </div>
          )}

          {/* ── Learned weights ── */}
          <div className="border border-border/40 p-4">
            <p className="text-[10px] font-mono text-muted-foreground/60 tracking-widest mb-3">
              CONVICTION COMPONENT WEIGHTS {isCalibrated ? "(LEARNED FROM YOUR DATA)" : "(BASE — AWAITING DATA)"}
            </p>
            <div className="space-y-2">
              {([
                { key: "drop",   label: "Drop Magnitude",   base: BASE.drop,   val: wts.drop,   lift: learnedWeights?.dropLift },
                { key: "trend",  label: "Pre-drop Trend",   base: BASE.trend,  val: wts.trend,  lift: learnedWeights?.trendLift },
                { key: "volOi",  label: "Vol / OI Ratio",   base: BASE.volOi,  val: wts.volOi,  lift: learnedWeights?.volOiLift },
                { key: "strike", label: "Strike Proximity", base: BASE.strike, val: wts.strike, lift: learnedWeights?.strikeLift },
              ] as const).map(({ key, label, base, val, lift }) => {
                const delta   = val - base;
                const barW    = Math.round((val / 100) * 100);
                const baseW   = Math.round((base / 100) * 100);
                const shifted = isCalibrated && Math.abs(delta) >= 0.5;
                return (
                  <div key={key} className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground/60 w-32 shrink-0">{label}</span>
                    <div className="flex-1 relative h-3 bg-secondary/50">
                      {/* Base marker */}
                      <div className="absolute top-0 bottom-0 w-px bg-border/60" style={{ left: `${baseW}%` }} />
                      {/* Learned bar */}
                      <div
                        className={`absolute top-0 left-0 h-full transition-all ${shifted ? (delta > 0 ? "bg-emerald-500/70" : "bg-red-500/60") : "bg-primary/50"}`}
                        style={{ width: `${barW}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-1.5 w-28 shrink-0">
                      <span className="text-xs font-mono font-bold text-foreground/80">{val.toFixed(1)}</span>
                      {shifted && (
                        <span className={`text-[10px] font-mono ${delta > 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {delta > 0 ? "▲" : "▼"}{Math.abs(delta).toFixed(1)}
                        </span>
                      )}
                      {lift != null && (
                        <span className={`text-[10px] font-mono text-muted-foreground/40`}>
                          ({lift > 0 ? "+" : ""}{(lift * 100).toFixed(0)}%)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {!isCalibrated && (
              <p className="text-[10px] font-mono text-muted-foreground/40 mt-2">
                Needs {20 - (learnedWeights?.sampleSize ?? 0)} more tracked setups before weight calibration kicks in.
              </p>
            )}
          </div>

          {/* ── Pattern breakdown ── */}
          {patterns.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* By tier */}
              {byTierPat.length > 0 && (
                <div className="border border-border/40 p-3">
                  <p className="text-[10px] font-mono text-muted-foreground/50 tracking-widest mb-2">BY TIER</p>
                  <div className="space-y-1.5">
                    {byTierPat.map((p: any) => (
                      <div key={p.key} className="flex items-center justify-between">
                        <span className="text-xs font-mono capitalize text-muted-foreground/70">{p.key}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-mono font-bold ${p.winRate >= 0.5 ? "text-emerald-400" : p.winRate >= 0.35 ? "text-amber-400" : "text-red-400"}`}>
                            {Math.round(p.winRate * 100)}%
                          </span>
                          <span className="text-[10px] font-mono text-muted-foreground/40">n={p.sampleSize}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* By conviction band */}
              {byBandPat.length > 0 && (
                <div className="border border-border/40 p-3">
                  <p className="text-[10px] font-mono text-muted-foreground/50 tracking-widest mb-2">BY CONVICTION</p>
                  <div className="space-y-1.5">
                    {byBandPat.map((p: any) => (
                      <div key={p.key} className="flex items-center justify-between">
                        <span className="text-xs font-mono capitalize text-muted-foreground/70">{p.key}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-mono font-bold ${p.winRate >= 0.5 ? "text-emerald-400" : p.winRate >= 0.35 ? "text-amber-400" : "text-red-400"}`}>
                            {Math.round(p.winRate * 100)}%
                          </span>
                          <span className="text-[10px] font-mono text-muted-foreground/40">n={p.sampleSize}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* By discount depth */}
              {byDepthPat.length > 0 && (
                <div className="border border-border/40 p-3">
                  <p className="text-[10px] font-mono text-muted-foreground/50 tracking-widest mb-2">BY DISCOUNT DEPTH</p>
                  <div className="space-y-1.5">
                    {byDepthPat.map((p: any) => (
                      <div key={p.key} className="flex items-center justify-between">
                        <span className="text-xs font-mono text-muted-foreground/70">{p.key}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-mono font-bold ${p.winRate >= 0.5 ? "text-emerald-400" : p.winRate >= 0.35 ? "text-amber-400" : "text-red-400"}`}>
                            {Math.round(p.winRate * 100)}%
                          </span>
                          <span className="text-[10px] font-mono text-muted-foreground/40">n={p.sampleSize}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* By ticker — top performers */}
          {byTickerPat.length > 0 && (
            <div className="border border-border/40 p-3">
              <p className="text-[10px] font-mono text-muted-foreground/50 tracking-widest mb-2">TOP TICKERS (≥5 RESOLVED SETUPS)</p>
              <div className="flex flex-wrap gap-3">
                {byTickerPat.map((p: any) => (
                  <div key={p.key} className="flex items-center gap-2 border border-border/30 bg-secondary/30 px-2.5 py-1.5">
                    <span className="text-xs font-mono font-bold text-foreground/80">{p.key}</span>
                    <span className={`text-xs font-mono font-bold ${p.winRate >= 0.5 ? "text-emerald-400" : p.winRate >= 0.35 ? "text-amber-400" : "text-red-400"}`}>
                      {Math.round(p.winRate * 100)}%
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground/40">
                      avg {p.avgPeakReturn >= 0 ? "+" : ""}{p.avgPeakReturn?.toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── AI Insights ── */}
          {insights.length > 0 && (
            <div className="border-t border-border/30 pt-4">
              <p className="text-[10px] font-mono text-muted-foreground/50 tracking-widest mb-3">FORMULA INTELLIGENCE REPORT</p>
              <ul className="space-y-2.5">
                {insights.map((insight: string, i: number) => (
                  <li key={i} className="flex gap-2.5 text-sm">
                    <span className="text-primary/60 font-mono text-xs mt-0.5 shrink-0">{i + 1}.</span>
                    <span className="text-muted-foreground leading-relaxed">{insight}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatPill({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-wide">{label}</span>
      <span className={`text-sm font-bold font-mono ${color ?? "text-foreground"}`}>{value}</span>
    </div>
  );
}

// ── Flash Pulse Header ────────────────────────────────────────────────────────

interface SymbolPulse {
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

interface MarketHeadline {
  symbol: string;
  text: string;
  source: string;
  publishedUtc: string;
  url: string;
}

function headlineAge(publishedUtc: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(publishedUtc).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

interface MarketPulse {
  flashReady: boolean;
  spy: SymbolPulse | null;
  qqq: SymbolPulse | null;
  headlines: MarketHeadline[];
  fetchedAt: string;
}

function useMarketPulse() {
  return useQuery<MarketPulse>({
    queryKey: ["market-pulse"],
    queryFn: async () => {
      const res = await fetch(`/api/discount-options/market-pulse`);
      if (!res.ok) throw new Error("Failed to fetch market pulse");
      return res.json();
    },
    refetchInterval: 3 * 60 * 1000, // every 3 min
    staleTime:       3 * 60 * 1000,
    retry: 2,
    retryDelay: 3000,
  });
}

// Intraday flush channel — 30m bars, rolling intraday high.
// dipPct = 0 when AT the high, goes negative as price falls.
// −1.25% crosses the intraday flush threshold (trigger-happy early signal).
const INTRADAY_FLUSH_PCT = 1.25;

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

// ── Flash Window Chart ──────────────────────────────────────────────────────────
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

function FlashWindowChart({
  spy, qqq, flashReady, fetchedAt, headlines,
}: { spy: SymbolPulse | null; qqq: SymbolPulse | null; flashReady: boolean; fetchedAt: string; headlines: MarketHeadline[] }) {
  const [chartSym, setChartSym] = useState<"SPY" | "QQQ">("SPY");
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

      {/* ── LIVE HEADLINES — recent SPY/QQQ news wire ── */}
      {headlines.length > 0 && (
        <div className="mx-5 mb-3 border border-white/6 overflow-hidden relative"
          style={{ background: "linear-gradient(90deg, rgba(245,158,11,0.05) 0%, transparent 30%)" }}>
          <div className="flex items-stretch">
            <div className="shrink-0 flex items-center gap-1.5 px-2.5 border-r border-amber-500/20 bg-amber-500/8">
              <span className="relative flex w-1.5 h-1.5">
                <span className="dhf-pulse-ring absolute inline-flex w-full h-full rounded-full bg-red-500/50" />
                <span className="relative inline-flex w-1.5 h-1.5 rounded-full bg-red-500" />
              </span>
              <span className="text-[8px] font-mono font-black text-amber-400/80 tracking-widest whitespace-nowrap">LIVE WIRE</span>
            </div>
            <div className="flex-1 overflow-hidden relative py-1.5">
              <div className="dhf-wire-track flex items-center gap-8 whitespace-nowrap will-change-transform">
                {[...headlines, ...headlines].map((h, i) => (
                  <a key={i} href={h.url || undefined} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 hover:opacity-100 opacity-90 transition-opacity">
                    <span className={`text-[9px] font-mono font-black px-1 py-px border ${
                      h.symbol === "SPY"
                        ? "text-amber-400 border-amber-500/30 bg-amber-500/8"
                        : h.symbol === "QQQ"
                          ? "text-sky-400 border-sky-500/30 bg-sky-500/8"
                          : "text-muted-foreground/60 border-white/12 bg-white/4"
                    }`}>
                      {h.symbol}
                    </span>
                    <span className="text-[10px] font-mono text-foreground/70">{h.text}</span>
                    <span className="text-[9px] font-mono text-muted-foreground/30">
                      {h.source && `${h.source} · `}{headlineAge(h.publishedUtc)}
                    </span>
                    <span className="text-white/10">|</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── FLUSH CHANNEL — 30-min SPY, rainbow heat band ── */}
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
              <linearGradient id="grad-channel" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="#7f1d1d" stopOpacity={0.85} />
                <stop offset="14%"  stopColor="#dc2626" stopOpacity={0.75} />
                <stop offset="32%"  stopColor="#ea580c" stopOpacity={0.62} />
                <stop offset="52%"  stopColor="#f59e0b" stopOpacity={0.48} />
                <stop offset="74%"  stopColor="#eab308" stopOpacity={0.30} />
                <stop offset="100%" stopColor="#eab308" stopOpacity={0.06} />
              </linearGradient>
              {/* Flush zone: emerald glow that dims with depth */}
              <linearGradient id="grad-flushzone" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="#10b981" stopOpacity={0.30} />
                <stop offset="45%"  stopColor="#059669" stopOpacity={0.14} />
                <stop offset="100%" stopColor="#022c22" stopOpacity={0.02} />
              </linearGradient>
              {/* Soft white under-line fill */}
              <linearGradient id="grad-line" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor="#ffffff" stopOpacity={0.05} />
                <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
              </linearGradient>
              {/* Glow filter for signal bubbles */}
              <filter id="bubble-glow" x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" /><feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Heat band: at-highs zone burns red→amber down to the trigger */}
            <ReferenceArea y1={-INTRADAY_FLUSH_PCT} y2={0.6} fill="url(#grad-channel)" stroke="none" ifOverflow="hidden" />
            {/* Flush zone: emerald glow below the trigger */}
            <ReferenceArea y1={-8} y2={-INTRADAY_FLUSH_PCT} fill="url(#grad-flushzone)" stroke="none" ifOverflow="hidden" />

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
              fill="url(#grad-line)"
              dot={false}
              isAnimationActive={false}
            />

            {/* Signal bubbles: green = flush trigger fired, red = back at highs */}
            {buySignals.map((s, i) => (
              <ReferenceDot key={`b${i}`} x={s.idx} y={s.dipPct} r={6}
                fill="#10b981" fillOpacity={0.9} stroke="#022c22" strokeWidth={1.5}
                ifOverflow="hidden" style={{ filter: "url(#bubble-glow)" }}
                label={{ value: "⚡", position: "center", style: { fontSize: 7 } }} />
            ))}
            {sellSignals.map((s, i) => (
              <ReferenceDot key={`s${i}`} x={s.idx} y={s.dipPct} r={5}
                fill="#ef4444" fillOpacity={0.85} stroke="#450a0a" strokeWidth={1.5}
                ifOverflow="hidden" style={{ filter: "url(#bubble-glow)" }} />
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
        <div className="ml-auto">
          <Link href="/opportunities?symbols=SPY,QQQ">
            <button className="flex items-center gap-1.5 text-[10px] font-mono font-bold tracking-widest text-amber-400/80 hover:text-amber-400 border border-amber-500/25 hover:border-amber-500/50 px-3 py-1.5 transition-colors bg-amber-500/5 hover:bg-amber-500/10">
              VIEW FLUSH DISCOUNTS · SPY &amp; QQQ <ArrowRight className="w-3 h-3" />
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}

function FlashPulseHeader() {
  const { data: pulse, isLoading } = useMarketPulse();

  if (isLoading || !pulse) {
    return (
      <div className="border border-amber-500/15 bg-card px-5 py-6 flex items-center gap-3"
           style={{ borderLeft: "4px solid rgba(245,158,11,0.25)" }}>
        <Loader2 className="w-4 h-4 animate-spin text-amber-500/30" />
        <span className="text-[11px] font-mono text-muted-foreground/30 tracking-widest">CHECKING MARKET CONDITIONS...</span>
      </div>
    );
  }

  const { flashReady, spy, qqq, fetchedAt } = pulse;

  // Build marquee items — SPY + QQQ, repeated for seamless infinite scroll
  type MarqueeItem = { symbol: string; price: number; pctBelowHigh: number; inFlush: boolean };
  const baseItems: MarqueeItem[] = [
    { symbol: "SPY", price: spy?.currentPrice ?? 0, pctBelowHigh: spy?.pctBelowHigh ?? 0, inFlush: spy?.recentBigDrop ?? false },
    { symbol: "QQQ", price: qqq?.currentPrice ?? 0, pctBelowHigh: qqq?.pctBelowHigh ?? 0, inFlush: qqq?.recentBigDrop ?? false },
  ];
  // Repeat 8x then double for the 50%-translate seamless loop
  const marqueeItems = [...Array(8).fill(baseItems).flat(), ...Array(8).fill(baseItems).flat()];

  return (
    <div
      className={`border bg-card overflow-hidden ${flashReady ? "border-amber-500/40" : "border-amber-500/15"}`}
      style={{ borderLeft: `4px solid ${flashReady ? "rgba(245,158,11,0.8)" : "rgba(245,158,11,0.3)"}` }}
    >
      {/* Scan line decoration */}
      <div
        className="dhf-scan-line pointer-events-none absolute left-0 w-full h-px"
        style={{ background: "linear-gradient(90deg, transparent, rgba(245,158,11,0.25), transparent)" }}
      />

      {/* ── Header ── */}
      <div className="relative px-5 pt-5 pb-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-black tracking-tight leading-none text-amber-400"
                    style={{ fontSize: "1.45rem" }}>
                FLUSH DISCOUNT HUNTER
              </span>
            </div>
            <p className="text-xs text-muted-foreground/50 font-mono mt-1.5 tracking-wide">
              MACRO FLUSH DETECTION ENGINE · ACTIVE
            </p>
          </div>

          {/* Status badge */}
          <div className="flex items-center gap-2.5 shrink-0 mt-0.5">
            {flashReady ? (
              <>
                <div className="relative flex items-center justify-center w-3 h-3">
                  <div className="dhf-pulse-ring absolute w-3 h-3 rounded-full bg-amber-400/40" />
                  <div className="relative w-2 h-2 rounded-full bg-amber-400" />
                </div>
                <span className="text-xs font-mono font-bold text-amber-400 tracking-widest">⚡ FLUSH OPEN</span>
              </>
            ) : (
              <>
                <div className="relative flex items-center justify-center w-3 h-3">
                  <div className="dhf-pulse-ring absolute w-3 h-3 rounded-full bg-emerald-500/40" />
                  <div className="relative w-2 h-2 rounded-full bg-emerald-400" />
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400 tracking-widest">LIVE</span>
              </>
            )}
          </div>
        </div>

        {/* Stat pills */}
        <div className="flex items-center gap-3 mt-3 flex-wrap">
          <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1">
            <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">WATCHING</span>
            <span className="text-xs font-black font-mono text-amber-400">2</span>
            <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">INDICES</span>
          </div>
          <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1">
            <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">HUNTING</span>
            <span className="text-xs font-black font-mono text-amber-400">2%</span>
            <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">FLUSH</span>
          </div>
          <div className="flex items-center gap-1.5 bg-secondary/80 border border-border/50 px-2.5 py-1">
            <span className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">REFRESH</span>
            <span className="text-xs font-black font-mono text-foreground/80">5MIN</span>
          </div>
          {fetchedAt && (
            <span className="text-[10px] font-mono text-muted-foreground/25 tracking-widest ml-auto">
              {format(parseISO(fetchedAt), "h:mma")}
            </span>
          )}
        </div>
      </div>

      {/* ── SPY / QQQ live marquee ── */}
      <div
        className="relative overflow-hidden border-t border-amber-500/10"
        style={{ background: "hsl(0 0% 5%)" }}
      >
        <div className="dhf-marquee-track py-1.5">
          {marqueeItems.map((item, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 mx-4">
              <span className={`text-[10px] font-black font-mono tracking-widest ${item.inFlush ? "text-amber-400" : "text-amber-400/50"}`}>
                {item.symbol}
              </span>
              {item.price > 0 && (
                <span className="text-[10px] font-mono text-white/35">
                  ${item.price.toFixed(2)}
                </span>
              )}
              <span className={`text-[10px] font-mono ${item.inFlush ? "text-amber-400 font-bold" : "text-muted-foreground/30"}`}>
                {item.inFlush ? "⚡ IN THE FLUSH" : `↓${Math.max(0, 2.0 - item.pctBelowHigh).toFixed(1)}% TO FLUSH`}
              </span>
              <span className="text-amber-500/15 text-[10px] font-mono">·</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── Chart section ── */}
      <FlashWindowChart spy={spy} qqq={qqq} flashReady={flashReady} fetchedAt={fetchedAt} headlines={pulse?.headlines ?? []} />
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: dashboard, isLoading } = useGetDiscountDashboard({
    query: {
      queryKey: getGetDiscountDashboardQueryKey(),
      refetchInterval: 30_000,
      refetchOnWindowFocus: true,
    }
  });

  const scanMutation = useTriggerDiscountScan({
    mutation: {
      onSuccess: () => {
        toast({ title: "Scan Complete", description: "New opportunities have been found." });
        queryClient.invalidateQueries({ queryKey: getGetDiscountDashboardQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListDiscountOpportunitiesQueryKey() });
      },
      onError: () => {
        toast({ title: "Scan Failed", description: "Could not complete the market scan.", variant: "destructive" });
      }
    }
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="font-mono text-sm tracking-widest animate-pulse">ANALYZING OPTIONS CHAIN...</p>
        </div>
      </div>
    );
  }

  if (!dashboard) return null;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-border">
        <div>
          <h1 className="text-4xl md:text-5xl font-bold font-sans tracking-tight mb-2 text-foreground">
            Deal Hunter's War Room
          </h1>
          <p className="text-muted-foreground font-mono">
            Tracking options down 40%+ from their 90-day peak.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="text-xs font-mono text-muted-foreground">
            LAST SCANNED: {dashboard.lastScanned ? new Date(dashboard.lastScanned).toLocaleTimeString() : 'NEVER'}
          </div>
          <Button
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending}
            className="w-full md:w-auto font-mono text-sm tracking-widest px-6"
            size="lg"
          >
            {scanMutation.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> SCANNING...</>
            ) : (
              <><Zap className="w-4 h-4 mr-2" /> SCAN NOW</>
            )}
          </Button>
        </div>
      </div>

      {/* Flash Pulse — market conditions header */}
      <FlashPulseHeader />

      {/* AI Strategy Insights */}
      <InsightsCard topDeals={dashboard.topDeals} />

      {/* Top Deals */}
      <div>
        <div className="flex items-center justify-between mb-6 mt-4">
          <h2 className="text-2xl font-bold font-sans flex items-center gap-3">
            <TrendingDown className="w-6 h-6 text-primary" />
            Top Discounted Assets
          </h2>
          <Link href="/opportunities">
            <Button variant="ghost" className="font-mono text-xs">
              VIEW ALL <ArrowRight className="w-3 h-3 ml-2" />
            </Button>
          </Link>
        </div>

        {dashboard.topDeals.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {dashboard.topDeals.map((deal, i) => (
              <OpportunityCard key={deal.id} opportunity={deal} delay={i * 100} />
            ))}
          </div>
        ) : (
          <Card className="border-dashed border-2 bg-transparent p-12 text-center">
            <CardContent>
              <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                <Search className="w-6 h-6 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-sans font-bold mb-2">No Active Deals</h3>
              <p className="text-muted-foreground font-mono text-sm max-w-md mx-auto mb-6">
                There are currently no options matching the 40%+ discount criteria.
              </p>
              <Button onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending}>
                RUN MARKET SCAN
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
