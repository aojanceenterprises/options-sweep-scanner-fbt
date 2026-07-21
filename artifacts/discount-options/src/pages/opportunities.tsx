import * as React from "react";
import { useState, useMemo, useEffect } from "react";
import { useListDiscountOpportunities, getListDiscountOpportunitiesQueryKey, useTriggerDiscountScan } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { OpportunityCard } from "@/components/opportunity-card";
import { OpportunityRow, OpportunityListHeader, MobileOpportunityCard, computePeriodStatus } from "@/components/opportunity-row";
import { Loader2, Search, Filter, Zap, ArrowDownNarrowWide, Clock, DollarSign, LayoutGrid, List, Target, Layers, Star, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Counts down to the next :00 or :30 mark — when the auto-scan fires. */
function useNextScanCountdown() {
  const getSecsToNext = () => {
    const now = new Date();
    const secs = now.getMinutes() * 60 + now.getSeconds();
    const next = secs < 1800 ? 1800 - secs : 3600 - secs;
    return next;
  };
  const [secs, setSecs] = useState(getSecsToNext);
  useEffect(() => {
    const id = setInterval(() => setSecs(getSecsToNext()), 1000);
    return () => clearInterval(id);
  }, []);
  const m = String(Math.floor(secs / 60)).padStart(2, "0");
  const s = String(secs % 60).padStart(2, "0");
  return `${m}:${s}`;
}

type SortMode   = "conviction" | "discount" | "recent";
type PriceRange = "all" | "under1" | "1to3" | "3to7" | "7to15";
type ViewMode   = "grid" | "list";

const PRICE_LABELS: Record<PriceRange, string> = {
  all:    "All Prices",
  under1: "Under $1",
  "1to3": "$1 – $3",
  "3to7": "$3 – $7",
  "7to15":"$7 – $15",
};

const TIER_BUTTONS = [
  { value: null,       label: "All Setups",                accent: undefined },
  { value: "bounce",   label: "⚡ Bounce  3-13 DTE",       accent: "text-orange-400 border-orange-400/60 font-bold" },
  { value: "swing",    label: "📈 Swing  14-45 DTE",       accent: "text-amber-400 border-amber-400/50"  },
  { value: "position", label: "🏦 Position  46+ DTE",      accent: "text-blue-400 border-blue-400/40"    },
] as const;

export default function Opportunities() {
  const [symbolSearch, setSymbolSearch] = useState("");
  const [activeTier, setActiveTier]     = useState<string | null>(null);
  const [sortMode, setSortMode]         = useState<SortMode>("conviction");
  const [priceRange, setPriceRange]     = useState<PriceRange>("all");
  const [viewMode, setViewMode]         = useState<ViewMode>("list");
  const [bestOnly, setBestOnly]         = useState(true);
  const queryClient = useQueryClient();
  const nextScan = useNextScanCountdown();

  const queryParams = {
    ...(symbolSearch ? { symbol: symbolSearch.toUpperCase() } : {}),
    ...(activeTier   ? { tier: activeTier as any }            : {}),
  };

  const { data: raw, isLoading } = useListDiscountOpportunities(queryParams, {
    query: { queryKey: getListDiscountOpportunitiesQueryKey(queryParams) },
  });

  const scanMutation = useTriggerDiscountScan({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListDiscountOpportunitiesQueryKey() }),
    },
  });

  // All filtered+sorted opportunities (before dedup)
  const sortedOpportunities = useMemo(() => {
    if (!raw) return [];
    let list = [...raw] as any[];

    list = list.filter((o) => {
      const p = o.currentPrice;
      if (priceRange === "under1") return p < 1;
      if (priceRange === "1to3")   return p >= 1 && p < 3;
      if (priceRange === "3to7")   return p >= 3 && p <= 7;
      if (priceRange === "7to15")  return p > 7 && p <= 15;
      return true;
    });

    if (sortMode === "conviction") {
      list.sort((a, b) => (b.convictionScore ?? 0) - (a.convictionScore ?? 0));
    } else if (sortMode === "recent") {
      list.sort((a, b) => {
        const da = a.triggerDate ?? "";
        const db = b.triggerDate ?? "";
        return db.localeCompare(da);
      });
    } else {
      list.sort((a, b) => b.discountPct - a.discountPct);
    }

    return list;
  }, [raw, sortMode, priceRange]);

  // Contract counts per ticker (from full sorted list, for "+N" badge)
  const tickerCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const o of sortedOpportunities) {
      counts[o.symbol] = (counts[o.symbol] ?? 0) + 1;
    }
    return counts;
  }, [sortedOpportunities]);

  // Apply best-only dedup (keep first = highest conviction per ticker)
  // Expired setups are hidden from Best Only and pushed to the bottom in All Contracts
  const opportunities = useMemo(() => {
    const isExpired = (o: any) =>
      computePeriodStatus(o.tier, o.dte, o.triggerDate) === 'expired';

    if (bestOnly) {
      // Best Only: skip expired entirely — entry window has closed, not tradeable
      const seen = new Set<string>();
      return sortedOpportunities.filter((o) => {
        if (isExpired(o)) return false;
        if (seen.has(o.symbol)) return false;
        seen.add(o.symbol);
        return true;
      });
    }

    // All Contracts: show expired at the very bottom, clearly separated
    const active  = sortedOpportunities.filter((o) => !isExpired(o));
    const expired = sortedOpportunities.filter((o) =>  isExpired(o));
    return [...active, ...expired];
  }, [sortedOpportunities, bestOnly]);

  const totalTickers  = opportunities.length;
  const totalContracts = sortedOpportunities.length;

  const filterChipClass = (active: boolean, accent?: string) =>
    `px-3 py-1.5 border text-xs font-medium whitespace-nowrap transition-colors rounded-sm cursor-pointer ${
      active
        ? accent
          ? `bg-transparent border-current ${accent}`
          : "bg-primary text-primary-foreground border-primary"
        : "bg-transparent text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
    }`;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="pb-4 border-b border-border flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight mb-1">Discounted Bounce Setups</h1>
          <p className="text-muted-foreground text-sm">
            Quality stocks that dropped from an uptrend — calls deeply discounted. One thesis, high conviction only.
          </p>
        </div>

        {/* Scan controls */}
        <div className="flex items-center gap-3 shrink-0 mt-1">
          <button
            onClick={() => scanMutation.mutate({})}
            disabled={scanMutation.isPending}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 rounded-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="Run a fresh market scan now"
          >
            {scanMutation.isPending
              ? <Loader2 className="w-3 h-3 animate-spin" />
              : <RefreshCw className="w-3 h-3" />}
            {scanMutation.isPending ? "Scanning…" : "Scan Now"}
          </button>
          <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/60" title="Auto-scan runs every 30 min during market hours">
            <Clock className="w-3 h-3" />
            <span>Next scan <span className="text-muted-foreground tabular-nums">{nextScan}</span></span>
          </div>
        </div>

        {/* Grid / List toggle */}
        <div className="flex items-center border border-border rounded-sm overflow-hidden shrink-0 mt-1">
          <button
            onClick={() => setViewMode("grid")}
            className={`p-2 transition-colors ${viewMode === "grid" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:text-foreground"}`}
            title="Grid view"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setViewMode("list")}
            className={`p-2 transition-colors border-l border-border ${viewMode === "list" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:text-foreground"}`}
            title="List view"
          >
            <List className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── Filter bar ─────────────────────────────────── */}
      <div className="flex flex-col gap-3">

        {/* Row 1: Symbol + Tier */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Filter by symbol…"
              className="pl-9 bg-secondary/50 border-border text-sm"
              value={symbolSearch}
              onChange={(e) => setSymbolSearch(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <Filter className="w-3.5 h-3.5 text-muted-foreground mr-1 shrink-0" />
            {TIER_BUTTONS.map(({ value, label, accent }) => (
              <button
                key={String(value)}
                onClick={() => setActiveTier(value)}
                className={filterChipClass(activeTier === value, accent)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: Sort + Price + Best-Only toggle */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1 border-t border-border/40">
          <div className="flex items-center gap-1.5 flex-wrap">
            <ArrowDownNarrowWide className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs text-muted-foreground mr-1">Sort:</span>
            <button onClick={() => setSortMode("conviction")} className={filterChipClass(sortMode === "conviction")}>
              <Target className="w-3 h-3 inline mr-1 mb-0.5" />
              Conviction
            </button>
            <button onClick={() => setSortMode("recent")} className={filterChipClass(sortMode === "recent")}>
              <Clock className="w-3 h-3 inline mr-1 mb-0.5" />
              Recent
            </button>
            <button onClick={() => setSortMode("discount")} className={filterChipClass(sortMode === "discount")}>
              Discount
            </button>

            {/* Separator */}
            <span className="text-border mx-1">|</span>

            {/* Best-only toggle */}
            <button
              onClick={() => setBestOnly(!bestOnly)}
              className={filterChipClass(bestOnly, bestOnly ? "text-amber-400 border-amber-400/60" : undefined)}
              title={bestOnly ? "Showing best contract per ticker — click to show all" : "Showing all contracts — click to show best only"}
            >
              <Star className="w-3 h-3 inline mr-1 mb-0.5" />
              {bestOnly ? "Best Only" : "All Contracts"}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <DollarSign className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs text-muted-foreground mr-1">Price:</span>
            {(["all", "under1", "1to3", "3to7", "7to15"] as PriceRange[]).map((r) => (
              <button key={r} onClick={() => setPriceRange(r)} className={filterChipClass(priceRange === r)}>
                {PRICE_LABELS[r]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Results ──────────────────────────────────────── */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : opportunities.length > 0 ? (
        <>
          <p className="text-xs text-muted-foreground -mt-2">
            {bestOnly
              ? `${totalTickers} ticker${totalTickers !== 1 ? "s" : ""} — best play each · ${totalContracts} total contracts`
              : `${totalContracts} contract${totalContracts !== 1 ? "s" : ""} across ${Object.keys(tickerCounts).length} tickers`}
            {sortMode === "conviction" ? " — sorted by conviction" : sortMode === "recent" ? " — sorted by most recent trigger" : " — sorted by biggest discount"}
            {priceRange !== "all" ? ` · ${PRICE_LABELS[priceRange]}` : ""}
          </p>

          {viewMode === "list" ? (
            <>
              {/* Mobile: stacked cards (hidden on sm+) */}
              <div className="sm:hidden space-y-2">
                {opportunities.map((opp) => (
                  <MobileOpportunityCard
                    key={opp.id}
                    opportunity={opp}
                    extraCount={bestOnly ? Math.max(0, (tickerCounts[opp.symbol] ?? 1) - 1) : 0}
                  />
                ))}
              </div>
              {/* Desktop: scrollable table (hidden on mobile) */}
              <div className="hidden sm:block border border-border rounded-sm overflow-hidden overflow-x-auto">
                <div className="min-w-[1392px]">
                  <OpportunityListHeader />
                  <div>
                    {opportunities.map((opp) => (
                      <OpportunityRow
                        key={opp.id}
                        opportunity={opp}
                        extraCount={bestOnly ? Math.max(0, (tickerCounts[opp.symbol] ?? 1) - 1) : 0}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {opportunities.map((opp, i) => (
                <OpportunityCard
                  key={opp.id}
                  opportunity={opp}
                  delay={Math.min(i * 50, 400)}
                  extraCount={bestOnly ? Math.max(0, (tickerCounts[opp.symbol] ?? 1) - 1) : 0}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border p-12">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Search className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-bold mb-2">No setups found</h3>
          <p className="text-muted-foreground text-sm max-w-md mb-6">
            {symbolSearch || activeTier || priceRange !== "all"
              ? "Try adjusting your filters."
              : "No high-conviction setups in the latest scan."}
          </p>
          {!symbolSearch && !activeTier && priceRange === "all" && (
            <Button onClick={() => scanMutation.mutate({})} disabled={scanMutation.isPending}>
              {scanMutation.isPending
                ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                : <Zap className="w-4 h-4 mr-2" />}
              Run Market Scan
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
