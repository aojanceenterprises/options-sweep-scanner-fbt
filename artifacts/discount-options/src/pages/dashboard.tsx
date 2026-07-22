import * as React from "react";
import { useState, useEffect, useRef, useCallback } from "react";
import { useGetDiscountDashboard, getGetDiscountDashboardQueryKey } from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { OpportunityCard } from "@/components/opportunity-card";
import { Loader2, Zap, ArrowRight, TrendingDown, Search, Brain, RefreshCw, ChevronDown, ChevronUp, CheckCircle2 } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";

import { useTriggerDiscountScan, getListDiscountOpportunitiesQueryKey } from "@workspace/api-client-react";

const ADMIN_KEY = "bdt_do_admin_secret";
const BASE_URL  = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function useAdminSecret() {
  const [secret, setSecretState] = useState<string | null>(() => localStorage.getItem(ADMIN_KEY));
  const set = useCallback((s: string) => {
    localStorage.setItem(ADMIN_KEY, s);
    setSecretState(s);
  }, []);
  const clear = useCallback(() => {
    localStorage.removeItem(ADMIN_KEY);
    setSecretState(null);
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
  if (!isAdmin) {
    return (
      <Card className="border-emerald-500/20 bg-emerald-500/5">
        <CardContent className="p-5 flex items-center gap-4">
          <button onClick={handleBrainClick} className="shrink-0 focus:outline-none">
            <Brain className="w-5 h-5 text-emerald-400" />
          </button>
          <div className="flex items-center gap-3 flex-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <p className="text-sm font-mono font-bold text-emerald-400 tracking-wide">DISCOUNT HUNTER FORMULA ACTIVE</p>
              <p className="text-xs text-muted-foreground font-mono mt-0.5">
                Proprietary scoring engine continuously hunting discounted options across {isLoading ? "…" : "the watchlist"}.
              </p>
            </div>
          </div>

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
        </CardContent>
      </Card>
    );
  }

  // ── Admin view ─────────────────────────────────────────────────────────────
  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardContent className="p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <button onClick={handleBrainClick} title="Triple-click to revoke admin" className="focus:outline-none">
              <Brain className="w-5 h-5 text-primary shrink-0" />
            </button>
            <h3 className="font-bold text-sm font-mono tracking-wide text-foreground">DISCOUNT HUNTER FORMULA</h3>
            {cached && (
              <span className="text-[10px] font-mono text-muted-foreground/50 border border-border/30 rounded px-1">CACHED</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-muted-foreground/40">
              {genAt ? format(parseISO(genAt), "MMM d h:mma") : ""}
            </span>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="text-muted-foreground/50 hover:text-muted-foreground transition-colors"
              title="Refresh insights"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-muted-foreground/50 hover:text-muted-foreground transition-colors"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Data quality warning */}
        {dataWarning && (
          <div className="mb-4 flex items-start gap-2 px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300/80 text-xs font-mono leading-relaxed">
            <span className="shrink-0 mt-0.5">⚠</span>
            <span>{dataWarning}</span>
          </div>
        )}

        {/* Stat strip */}
        {stats && (
          <div className="flex flex-wrap gap-4 mb-4 pb-4 border-b border-primary/10">
            <StatPill label="Archived setups" value={stats.totalArchived} />
            <StatPill
              label="Tracked"
              value={`${stats.trackedRows} (${coveragePct}%)`}
              color={coveragePct >= 50 ? "text-emerald-400" : coveragePct >= 20 ? "text-amber-400" : "text-red-400/70"}
            />
            {stats.trackedRows >= 5 && (
              <>
                <StatPill
                  label="Win rate"
                  value={`${Math.round(stats.winRate * 100)}%`}
                  color={stats.winRate >= 0.4 ? "text-emerald-400" : "text-red-400"}
                />
                <StatPill
                  label="T1 hit rate"
                  value={`${Math.round(stats.t1HitRate * 100)}%`}
                  color={stats.t1HitRate >= 0.2 ? "text-emerald-400" : "text-muted-foreground"}
                />
                <StatPill
                  label="Avg peak return"
                  value={`${stats.avgPeakReturn >= 0 ? "+" : ""}${stats.avgPeakReturn?.toFixed(1)}%`}
                  color={stats.avgPeakReturn >= 0 ? "text-emerald-400" : "text-red-400"}
                />
              </>
            )}
          </div>
        )}

        {/* Insights */}
        {expanded && (
          <ul className="space-y-2.5">
            {insights.map((insight, i) => (
              <li key={i} className="flex gap-2.5 text-sm">
                <span className="text-primary/60 font-mono text-xs mt-0.5 shrink-0">{i + 1}.</span>
                <span className="text-muted-foreground leading-relaxed">{insight}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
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
