import * as React from "react";
import { useState, useMemo, useEffect } from "react";
import { useListDiscountOpportunities, getListDiscountOpportunitiesQueryKey, useTriggerDiscountScan, useListDiscountHistory } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { OpportunityCard } from "@/components/opportunity-card";
import { OpportunityRow, OpportunityListHeader, MobileOpportunityCard, computePeriodStatus } from "@/components/opportunity-row";
import { Loader2, Search, Filter, Zap, ArrowDownNarrowWide, Clock, DollarSign, LayoutGrid, List, Target, Layers, Star, RefreshCw, History, CheckCircle2, XCircle, RefreshCcw, Hourglass, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format, parseISO } from "date-fns";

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
type TabMode    = "active" | "history";

// ── Archive reason badge ───────────────────────────────────────────────────────
const REASON_META: Record<string, { label: string; color: string; Icon: React.FC<{ className?: string }> }> = {
  window_closed:    { label: "Window Closed",  color: "border-amber-500/40 bg-amber-500/10 text-amber-400",   Icon: Hourglass    },
  expired_contract: { label: "Contract Expired", color: "border-red-500/40 bg-red-500/10 text-red-400",       Icon: XCircle      },
  superseded:       { label: "Replaced",        color: "border-border/40 bg-secondary/60 text-muted-foreground", Icon: RefreshCcw },
  no_signal:        { label: "Setup Faded",     color: "border-border/40 bg-secondary/60 text-muted-foreground", Icon: CheckCircle2 },
  no_contracts:     { label: "Chain Closed",    color: "border-border/40 bg-secondary/60 text-muted-foreground", Icon: Ban         },
};

function ArchiveReasonBadge({ reason }: { reason: string | null }) {
  const meta = reason ? (REASON_META[reason] ?? REASON_META["no_signal"]) : REASON_META["no_signal"];
  const { label, color, Icon } = meta;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border text-[10px] font-mono font-medium ${color}`}>
      <Icon className="w-3 h-3 shrink-0" />
      {label}
    </span>
  );
}

// ── Milestone badges ───────────────────────────────────────────────────────────
function MilestoneBadges({ t1HitAt, t2HitAt, t3HitAt, peakReturnPct }: {
  t1HitAt?: string | null;
  t2HitAt?: string | null;
  t3HitAt?: string | null;
  peakReturnPct?: number | null;
}) {
  const anyHit = t1HitAt || t2HitAt || t3HitAt;
  if (!anyHit && peakReturnPct == null) return <span className="text-muted-foreground/40 text-[10px]">—</span>;

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {t1HitAt && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold font-mono"
          title={`T1 hit ${format(parseISO(t1HitAt), "MMM d h:mma")}`}>
          T1 ✓
        </span>
      )}
      {t2HitAt && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-bold font-mono"
          title={`T2 hit ${format(parseISO(t2HitAt), "MMM d h:mma")}`}>
          T2 ✓
        </span>
      )}
      {t3HitAt && (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-primary/15 border border-primary/30 text-primary text-[10px] font-bold font-mono"
          title={`T3 hit ${format(parseISO(t3HitAt), "MMM d h:mma")}`}>
          T3 ✓
        </span>
      )}
      {!anyHit && peakReturnPct != null && (
        <span className={`text-[10px] font-mono ${peakReturnPct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
          {peakReturnPct >= 0 ? "+" : ""}{peakReturnPct.toFixed(1)}%
        </span>
      )}
    </div>
  );
}

// ── History row ────────────────────────────────────────────────────────────────
function HistoryRow({ opp }: { opp: any }) {
  const tierColor =
    opp.tier === "bounce"   ? "text-orange-400" :
    opp.tier === "swing"    ? "text-amber-400"  :
    "text-blue-400";

  const archivedDate = opp.archivedAt
    ? format(parseISO(opp.archivedAt), "MMM d")
    : opp.triggerDate
    ? format(parseISO(opp.triggerDate), "MMM d")
    : "—";

  const entryPrice: number | null = opp.triggerPrice ?? null;
  const lastPrice: number = opp.currentPrice;
  const returnPct = entryPrice && entryPrice > 0
    ? ((lastPrice - entryPrice) / entryPrice) * 100
    : null;
  // Use persisted peakReturnPct if available, fall back to point-in-time calc
  const displayReturn: number | null = opp.peakReturnPct ?? returnPct;

  // Outcome dot: green=T1+ hit, amber=positive no milestone, red=loss, gray=unknown
  const outcomeDot =
    opp.t1HitAt || opp.t2HitAt || opp.t3HitAt ? "bg-emerald-400" :
    displayReturn != null && displayReturn > 0   ? "bg-emerald-400/50" :
    displayReturn != null && displayReturn < 0   ? "bg-red-400/70" :
    "bg-muted-foreground/30";

  const outcomeTitle =
    opp.t3HitAt ? "T3 hit (+200%)" :
    opp.t2HitAt ? "T2 hit (+100%)" :
    opp.t1HitAt ? "T1 hit (+50%)" :
    displayReturn != null ? `Peak return: ${displayReturn >= 0 ? "+" : ""}${displayReturn.toFixed(1)}%` :
    "Outcome unknown";

  return (
    <div className="flex items-center gap-3 px-4 py-3 border-b border-border/40 hover:bg-secondary/30 transition-colors text-xs font-mono">
      {/* Outcome dot */}
      <div className="shrink-0 flex items-center justify-center w-5">
        <span className={`w-2 h-2 rounded-full ${outcomeDot}`} title={outcomeTitle} />
      </div>
      {/* Symbol + contract */}
      <div className="w-28 shrink-0">
        <p className="font-bold text-foreground">{opp.symbol}</p>
        <p className="text-muted-foreground/60 text-[10px] truncate">{opp.contractTicker.replace("O:", "")}</p>
      </div>
      {/* Tier */}
      <div className="w-24 shrink-0">
        <span className={`text-[10px] font-bold uppercase tracking-wide ${tierColor}`}>{opp.tier}</span>
        <p className="text-muted-foreground/60">{opp.dte}d DTE</p>
      </div>
      {/* Entry → last price + return */}
      <div className="w-32 shrink-0 text-right">
        {entryPrice != null ? (
          <>
            <p className="text-foreground">
              ${entryPrice.toFixed(2)}
              <span className="text-muted-foreground/50 mx-0.5">→</span>
              ${lastPrice.toFixed(2)}
            </p>
            {displayReturn != null && (
              <p className={`text-[10px] font-bold ${displayReturn >= 50 ? "text-emerald-400" : displayReturn >= 0 ? "text-emerald-400/70" : "text-red-400"}`}>
                {displayReturn >= 0 ? "+" : ""}{displayReturn.toFixed(1)}% {opp.peakReturnPct != null ? "peak" : ""}
              </p>
            )}
          </>
        ) : (
          <p className="text-foreground">${lastPrice.toFixed(2)}</p>
        )}
      </div>
      {/* Milestones hit */}
      <div className="w-28 shrink-0">
        <MilestoneBadges
          t1HitAt={opp.t1HitAt}
          t2HitAt={opp.t2HitAt}
          t3HitAt={opp.t3HitAt}
          peakReturnPct={opp.peakReturnPct}
        />
      </div>
      {/* Triggered */}
      <div className="w-16 shrink-0 text-right">
        <p className="text-foreground">{opp.triggerDate ? format(parseISO(opp.triggerDate), "MMM d") : "—"}</p>
        <p className="text-muted-foreground/60">triggered</p>
      </div>
      {/* Archived */}
      <div className="w-16 shrink-0 text-right">
        <p className="text-foreground">{archivedDate}</p>
        <p className="text-muted-foreground/60">archived</p>
      </div>
      {/* Reason */}
      <div className="flex-1 flex justify-end">
        <ArchiveReasonBadge reason={opp.archivedReason} />
      </div>
    </div>
  );
}

const PRICE_LABELS: Record<PriceRange, string> = {
  all:    "All Prices",
  under1: "Under $1",
  "1to3": "$1 – $3",
  "3to7": "$3 – $7",
  "7to15":"$7 – $15",
};

const TIER_BUTTONS = [
  { value: null,         label: "All Setups",                 accent: undefined },
  { value: "spikedown",  label: "⚡ Spike Down",              accent: "text-red-300 border-red-400/60 font-bold" },
  { value: "bounce",     label: "🔁 Bounce  3-13 DTE",        accent: "text-orange-400 border-orange-400/60 font-bold" },
  { value: "swing",      label: "📈 Swing  14-45 DTE",        accent: "text-amber-400 border-amber-400/50"  },
  { value: "position",   label: "🏦 Position  46+ DTE",       accent: "text-blue-400 border-blue-400/40"    },
] as const;

export default function Opportunities() {
  const [tabMode, setTabMode]           = useState<TabMode>("active");
  const [symbolSearch, setSymbolSearch] = useState("");
  const [activeTier, setActiveTier]     = useState<string | null>(null);
  const [sortMode, setSortMode]         = useState<SortMode>("conviction");
  const [priceRange, setPriceRange]     = useState<PriceRange>("all");
  const [viewMode, setViewMode]         = useState<ViewMode>("list");
  const [bestOnly, setBestOnly]         = useState(true);
  const [historyOffset, setHistoryOffset] = useState(0);
  const HISTORY_PAGE = 60;
  const queryClient = useQueryClient();
  const nextScan = useNextScanCountdown();

  const queryParams = {
    ...(symbolSearch ? { symbol: symbolSearch.toUpperCase() } : {}),
    ...(activeTier   ? { tier: activeTier as any }            : {}),
  };

  const { data: raw, isLoading } = useListDiscountOpportunities(queryParams, {
    query: { queryKey: getListDiscountOpportunitiesQueryKey(queryParams) },
  });

  const historyParams = {
    ...(symbolSearch ? { symbol: symbolSearch.toUpperCase() } : {}),
    ...(activeTier   ? { tier: activeTier as any }            : {}),
    limit:  HISTORY_PAGE,
    offset: historyOffset,
  };
  const { data: historyRaw, isLoading: historyLoading } = useListDiscountHistory(historyParams, {
    query: { enabled: tabMode === "history" },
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

  // Contract counts per (symbol + tier) bucket, for "+N more in this tier" badge
  const tierBucketCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const o of sortedOpportunities) {
      const key = `${o.symbol}|${o.tier}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [sortedOpportunities]);

  // Apply best-only dedup — keep the highest-conviction contract per (symbol + tier).
  // This means WMT can show a bounce row, a swing row, AND a position row when all
  // three qualify — you see the full trade opportunity across time horizons.
  // Expired setups are hidden from Best Only and pushed to the bottom in All Contracts.
  const opportunities = useMemo(() => {
    const isExpired = (o: any) =>
      computePeriodStatus(o.tier, o.dte, o.triggerDate) === 'expired';

    if (bestOnly) {
      // Best Only: one row per tier per ticker — skip expired entirely
      const seen = new Set<string>();
      return sortedOpportunities.filter((o) => {
        if (isExpired(o)) return false;
        const key = `${o.symbol}|${o.tier}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    // All Contracts: show expired at the very bottom, clearly separated
    const active  = sortedOpportunities.filter((o) => !isExpired(o));
    const expired = sortedOpportunities.filter((o) =>  isExpired(o));
    return [...active, ...expired];
  }, [sortedOpportunities, bestOnly]);

  const totalTickers   = useMemo(() => new Set(opportunities.map((o) => o.symbol)).size, [opportunities]);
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

        <div className="flex items-center gap-3 shrink-0 mt-1">
          {/* Tab toggle */}
          <div className="flex items-center border border-border rounded-sm overflow-hidden">
            <button
              onClick={() => setTabMode("active")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium transition-colors ${tabMode === "active" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:text-foreground"}`}
            >
              <Zap className="w-3 h-3" /> Active
            </button>
            <button
              onClick={() => { setTabMode("history"); setHistoryOffset(0); }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium border-l border-border transition-colors ${tabMode === "history" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:text-foreground"}`}
            >
              <History className="w-3 h-3" /> Past Setups
            </button>
          </div>

          {/* Scan controls — only in active tab */}
          {tabMode === "active" && (
            <>
              <button
                onClick={() => scanMutation.mutate({})}
                disabled={scanMutation.isPending}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 rounded-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title="Run a fresh market scan now"
              >
                {scanMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                {scanMutation.isPending ? "Scanning…" : "Scan Now"}
              </button>
              <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/60" title="Auto-scan runs every 30 min during market hours">
                <Clock className="w-3 h-3" />
                <span>Next scan <span className="text-muted-foreground tabular-nums">{nextScan}</span></span>
              </div>
            </>
          )}

          {/* Grid / List toggle — only in active tab */}
          {tabMode === "active" && (
            <div className="flex items-center border border-border rounded-sm overflow-hidden">
              <button onClick={() => setViewMode("grid")} className={`p-2 transition-colors ${viewMode === "grid" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:text-foreground"}`} title="Grid view">
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setViewMode("list")} className={`p-2 transition-colors border-l border-border ${viewMode === "list" ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:text-foreground"}`} title="List view">
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Shared filter bar (symbol + tier work for both tabs) ───────────── */}
      <div className="flex flex-col gap-3">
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
              <button key={String(value)} onClick={() => setActiveTier(value)} className={filterChipClass(activeTier === value, accent)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: active-tab-only sort/price/best controls */}
        {tabMode === "active" && (
          <div className="flex flex-col sm:flex-row gap-3 pt-1 border-t border-border/40">
            <div className="flex items-center gap-1.5 flex-wrap">
              <ArrowDownNarrowWide className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span className="text-xs text-muted-foreground mr-1">Sort:</span>
              <button onClick={() => setSortMode("conviction")} className={filterChipClass(sortMode === "conviction")}>
                <Target className="w-3 h-3 inline mr-1 mb-0.5" />Conviction
              </button>
              <button onClick={() => setSortMode("recent")} className={filterChipClass(sortMode === "recent")}>
                <Clock className="w-3 h-3 inline mr-1 mb-0.5" />Recent
              </button>
              <button onClick={() => setSortMode("discount")} className={filterChipClass(sortMode === "discount")}>
                Discount
              </button>
              <span className="text-border mx-1">|</span>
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
        )}
      </div>

      {/* ── Active setups ─────────────────────────────────────────────────── */}
      {tabMode === "active" && (
        isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : opportunities.length > 0 ? (
          <>
            <p className="text-xs text-muted-foreground -mt-2">
              {bestOnly
                ? `${totalTickers} ticker${totalTickers !== 1 ? "s" : ""} — best per tier · ${totalContracts} total contracts`
                : `${totalContracts} contract${totalContracts !== 1 ? "s" : ""} across ${totalTickers} tickers`}
              {sortMode === "conviction" ? " — sorted by conviction" : sortMode === "recent" ? " — sorted by most recent trigger" : " — sorted by biggest discount"}
              {priceRange !== "all" ? ` · ${PRICE_LABELS[priceRange]}` : ""}
            </p>
            {viewMode === "list" ? (
              <>
                <div className="sm:hidden space-y-2">
                  {opportunities.map((opp) => (
                    <MobileOpportunityCard key={opp.id} opportunity={opp} extraCount={bestOnly ? Math.max(0, (tierBucketCounts[`${opp.symbol}|${opp.tier}`] ?? 1) - 1) : 0} />
                  ))}
                </div>
                <div className="hidden sm:block border border-border rounded-sm overflow-hidden overflow-x-auto">
                  <div className="min-w-[1392px]">
                    <OpportunityListHeader />
                    <div>
                      {opportunities.map((opp) => (
                        <OpportunityRow key={opp.id} opportunity={opp} extraCount={bestOnly ? Math.max(0, (tierBucketCounts[`${opp.symbol}|${opp.tier}`] ?? 1) - 1) : 0} />
                      ))}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {opportunities.map((opp, i) => (
                  <OpportunityCard key={opp.id} opportunity={opp} delay={Math.min(i * 50, 400)} extraCount={bestOnly ? Math.max(0, (tierBucketCounts[`${opp.symbol}|${opp.tier}`] ?? 1) - 1) : 0} />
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
                {scanMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
                Run Market Scan
              </Button>
            )}
          </div>
        )
      )}

      {/* ── Past Setups ───────────────────────────────────────────────────── */}
      {tabMode === "history" && (
        historyLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (historyRaw?.length ?? 0) > 0 ? (
          <>
            <p className="text-xs text-muted-foreground -mt-2">
              {historyRaw!.length} archived setup{historyRaw!.length !== 1 ? "s" : ""}
              {historyOffset > 0 ? ` · page ${Math.floor(historyOffset / HISTORY_PAGE) + 1}` : ""}
              {" · "} newest first
            </p>
            {/* Legend */}
            <div className="flex items-center gap-3 flex-wrap text-[10px] font-mono text-muted-foreground/60 -mt-2">
              <span className="font-semibold text-muted-foreground/80 mr-1">Why archived:</span>
              {Object.entries(REASON_META).map(([key, { label, color }]) => (
                <span key={key} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border ${color}`}>{label}</span>
              ))}
            </div>
            {/* Table */}
            <div className="border border-border rounded-sm overflow-hidden">
              {/* Header */}
              <div className="flex items-center gap-4 px-4 py-2 bg-secondary/60 text-[10px] font-mono font-semibold text-muted-foreground/70 uppercase tracking-wide border-b border-border">
                <div className="w-32 shrink-0">Symbol</div>
                <div className="w-28 shrink-0">Tier / DTE</div>
                <div className="w-20 shrink-0 text-right">Discount</div>
                <div className="w-20 shrink-0 text-right">Last Price</div>
                <div className="w-20 shrink-0 text-right">Triggered</div>
                <div className="w-20 shrink-0 text-right">Archived</div>
                <div className="flex-1 text-right">Reason</div>
              </div>
              {historyRaw!.map((opp: any) => <HistoryRow key={opp.id} opp={opp} />)}
            </div>
            {/* Pagination */}
            <div className="flex items-center justify-between pt-2">
              <button
                disabled={historyOffset === 0}
                onClick={() => setHistoryOffset(Math.max(0, historyOffset - HISTORY_PAGE))}
                className="px-3 py-1.5 text-xs font-mono border border-border rounded-sm text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                ← Newer
              </button>
              <button
                disabled={(historyRaw?.length ?? 0) < HISTORY_PAGE}
                onClick={() => setHistoryOffset(historyOffset + HISTORY_PAGE)}
                className="px-3 py-1.5 text-xs font-mono border border-border rounded-sm text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                Older →
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border p-12">
            <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
              <History className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-bold mb-2">No history yet</h3>
            <p className="text-muted-foreground text-sm max-w-md">
              Past setups will appear here as they get replaced, expire, or close their entry windows.
            </p>
          </div>
        )
      )}
    </div>
  );
}
