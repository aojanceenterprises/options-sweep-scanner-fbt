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
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea } from "recharts";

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
function InsightsCard() {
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
  trend: "up" | "flat" | "down";
  bars: Array<{ date: string; close: number }>;
}

interface MarketPulse {
  flashReady: boolean;
  spy: SymbolPulse | null;
  qqq: SymbolPulse | null;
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

// Normalize bars so the first close = 100 for a relative % chart
function normalizeBars(bars: Array<{ date: string; close: number }>) {
  if (!bars.length) return [];
  const base = bars[0]!.close;
  if (base === 0) return bars.map(b => ({ ...b, pct: 0 }));
  return bars.map(b => ({
    date:  b.date.slice(5), // "MM-DD"
    close: b.close,
    pct:   Math.round(((b.close - base) / base) * 10000) / 100,
  }));
}

function SymbolCard({ data }: { data: SymbolPulse }) {
  const norm = normalizeBars(data.bars);
  const base = data.bars[0]?.close ?? 1;

  // Convert an absolute price to the normalized-% scale used by the chart
  const toNorm = (price: number) =>
    base > 0 ? Math.round(((price - base) / base) * 10000) / 100 : 0;

  // Flash window thresholds (in chart's normalized-% space):
  //   - entry: 2% below 20d high — anti-recovery gate lifts, window opens
  //   - deep:  4% below 20d high — guaranteed flash trigger (recentBigDrop)
  const windowEntryPct = toNorm(data.high20d * 0.98);
  const windowDeepPct  = toNorm(data.high20d * 0.96);
  const high20dPct     = toNorm(data.high20d);

  // How many more % below current price to reach the window entry
  const pctToWindow = Math.max(0, 2 - data.pctBelowHigh);
  const windowEntryPrice = data.high20d * 0.98;

  const isDown = data.change1d < 0;
  const changeColor = isDown ? "text-red-400" : "text-emerald-400";
  const areaColor   = data.recentBigDrop ? "#f59e0b" : isDown ? "#ef4444" : "#10b981";
  const TrendIcon   = data.trend === "up" ? TrendingUp : data.trend === "down" ? TrendingDown : Minus;
  const trendColor  = data.trend === "up" ? "text-emerald-400" : data.trend === "down" ? "text-red-400" : "text-amber-400";

  return (
    <div className={`border p-3 flex flex-col gap-2 ${data.recentBigDrop ? "border-amber-500/40 bg-amber-500/5" : "border-border/50 bg-card/60"}`}>
      {/* Symbol + status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-black text-lg font-mono tracking-tight">{data.symbol}</span>
          {data.recentBigDrop && (
            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-amber-500/20 border border-amber-500/40 text-amber-400 tracking-widest">
              IN DIP
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <TrendIcon className={`w-3.5 h-3.5 ${trendColor}`} />
          <span className={`text-[10px] font-mono font-bold ${trendColor}`}>
            {data.trend}
          </span>
        </div>
      </div>

      {/* Price row */}
      <div className="flex items-end justify-between">
        <div>
          <div className="text-2xl font-bold font-mono">${data.currentPrice.toFixed(2)}</div>
          <div className={`text-xs font-mono font-bold ${changeColor}`}>
            {data.change1d >= 0 ? "+" : ""}{data.change1d.toFixed(2)}% today
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-mono text-muted-foreground/60 tracking-widest">FROM 20D HIGH</div>
          <div className={`text-sm font-bold font-mono ${data.pctBelowHigh > 3 ? "text-red-400" : data.pctBelowHigh > 1 ? "text-amber-400" : "text-emerald-400"}`}>
            {data.pctBelowHigh > 0 ? "−" : "+"}{Math.abs(data.pctBelowHigh).toFixed(1)}%
          </div>
          <div className="text-[10px] font-mono text-muted-foreground/40">High: ${data.high20d.toFixed(2)}</div>
        </div>
      </div>

      {/* Sparkline chart with Flash Window overlay */}
      <div className="h-[88px] -mx-1 relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={norm} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
            <defs>
              <linearGradient id={`grad-${data.symbol}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor={areaColor} stopOpacity={0.35} />
                <stop offset="95%" stopColor={areaColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>

            {/* Flash window shaded zone: amber band between -2% and -4% from 20d high */}
            <ReferenceArea
              y1={windowDeepPct}
              y2={windowEntryPct}
              fill="rgba(245,158,11,0.10)"
              stroke="rgba(245,158,11,0.30)"
              strokeDasharray="4 3"
              strokeWidth={1}
              ifOverflow="visible"
            />

            {/* 20d high reference line */}
            <ReferenceLine
              y={high20dPct}
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="3 3"
              strokeWidth={1}
            />

            {/* Baseline */}
            <ReferenceLine y={0} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />

            <XAxis dataKey="date" hide />
            <YAxis domain={["auto", "auto"]} hide />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0]?.payload as { date: string; close: number; pct: number };
                return (
                  <div className="bg-background border border-border/60 px-2 py-1 text-[10px] font-mono">
                    <div className="text-muted-foreground">{p.date}</div>
                    <div className="font-bold">${p.close.toFixed(2)}</div>
                    <div className={p.pct >= 0 ? "text-emerald-400" : "text-red-400"}>
                      {p.pct >= 0 ? "+" : ""}{p.pct.toFixed(2)}%
                    </div>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="pct"
              stroke={areaColor}
              strokeWidth={1.5}
              fill={`url(#grad-${data.symbol})`}
              dot={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Flash window target strip */}
      {data.recentBigDrop ? (
        <div className="flex items-center gap-2 px-2 py-1.5 bg-amber-500/10 border border-amber-500/25 rounded-sm">
          <span className="text-amber-400 text-[10px]">⚡</span>
          <span className="text-[10px] font-mono font-bold text-amber-400 tracking-widest">FLASH WINDOW ACTIVE</span>
          <span className="ml-auto text-[10px] font-mono text-amber-400/60">{data.pctBelowHigh.toFixed(1)}% off high</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 px-2 py-1.5 bg-card/40 border border-border/30 rounded-sm">
          <span className="text-[10px] font-mono text-muted-foreground/40 tracking-widest">FLASH WINDOW</span>
          <span className="text-[10px] font-mono text-muted-foreground/60 ml-auto">
            ↓ ${windowEntryPrice.toFixed(2)}
          </span>
          <span className="text-[10px] font-mono text-amber-500/70 font-bold">
            −{pctToWindow.toFixed(1)}% away
          </span>
        </div>
      )}
    </div>
  );
}

function FlashPulseHeader() {
  const { data: pulse, isLoading } = useMarketPulse();

  if (isLoading || !pulse) {
    return (
      <div className="border border-border/40 bg-card/40 p-4 flex items-center gap-3">
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        <span className="text-xs font-mono text-muted-foreground/60 tracking-widest">READING MARKET CONDITIONS...</span>
      </div>
    );
  }

  const { flashReady, spy, qqq, fetchedAt } = pulse;

  return (
    <div className={`border overflow-hidden ${flashReady ? "border-amber-500/50 bg-amber-950/10" : "border-border/40 bg-card/30"}`}>
      {/* Status banner */}
      <div className={`flex items-center justify-between px-4 py-3 border-b ${flashReady ? "border-amber-500/30 bg-amber-500/10" : "border-border/30"}`}>
        <div className="flex items-center gap-3">
          {/* Indicator dot */}
          <div className="relative flex items-center justify-center w-3 h-3 shrink-0">
            {flashReady ? (
              <>
                <div className="absolute w-3 h-3 rounded-full bg-amber-500/40 animate-ping" />
                <div className="relative w-2 h-2 rounded-full bg-amber-400" />
              </>
            ) : (
              <div className="w-2 h-2 rounded-full bg-muted-foreground/30" />
            )}
          </div>
          <div>
            <span className={`font-black tracking-wider text-sm font-mono ${flashReady ? "text-amber-400" : "text-muted-foreground/50"}`}>
              {flashReady ? "⚡ FLASH DISCOUNT READY" : "— NO FLASH DISCOUNT"}
            </span>
            <p className={`text-[10px] font-mono mt-0.5 ${flashReady ? "text-amber-400/60" : "text-muted-foreground/30"}`}>
              {flashReady
                ? "SPY/QQQ IN DIP ZONE · FLASH SETUPS ACTIVE · BUY THE FLUSH"
                : "MARKET AT OR NEAR HIGHS · STANDARD DISCOUNT SETUPS ONLY"}
            </p>
          </div>
        </div>
        <div className="text-[10px] font-mono text-muted-foreground/40 shrink-0">
          {fetchedAt ? format(parseISO(fetchedAt), "h:mma") : ""}
        </div>
      </div>

      {/* Symbol cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3">
        {spy && <SymbolCard data={spy} />}
        {qqq && <SymbolCard data={qqq} />}
      </div>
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

      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-secondary/30 border-border">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-muted-foreground mb-2">TOTAL OPPORTUNITIES</div>
            <div className="text-4xl font-sans font-bold">{dashboard.totalOpportunities}</div>
          </CardContent>
        </Card>
        <Card className="bg-weekend/5 border-weekend/20">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-weekend mb-2">WEEKEND DEAL (40%+)</div>
            <div className="text-4xl font-sans font-bold text-weekend">{dashboard.byTier.weekend}</div>
          </CardContent>
        </Card>
        <Card className="bg-black-friday/5 border-black-friday/20">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-black-friday mb-2">BLACK FRIDAY (60%+)</div>
            <div className="text-4xl font-sans font-bold text-black-friday">{dashboard.byTier.blackFriday}</div>
          </CardContent>
        </Card>
        <Card className="bg-black-friday-plus/5 border-black-friday-plus/20">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-black-friday-plus mb-2">BF PLUS (75%+)</div>
            <div className="text-4xl font-sans font-bold text-black-friday-plus">{dashboard.byTier.blackFridayPlus}</div>
          </CardContent>
        </Card>
      </div>

      {/* AI Strategy Insights */}
      <InsightsCard />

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
