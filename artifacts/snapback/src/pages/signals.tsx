import { useState, useMemo } from "react";
import { useListSignals, getListSignalsQueryKey, type OptionSignal } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TierBadge } from "@/components/tier-badge";
import { Link } from "wouter";
import { Trophy, AlertTriangle, Zap, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { format, formatDistanceStrict } from "date-fns";

// ─── Logo ────────────────────────────────────────────────────────────────────

function TickerLogo({ symbol, size = 56 }: { symbol: string; size?: number }) {
  const [error, setError] = useState(false);
  if (error) {
    return (
      <div
        className="rounded-full bg-primary/20 flex items-center justify-center font-mono font-bold text-primary shrink-0"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.28) }}
      >
        {symbol.slice(0, 2)}
      </div>
    );
  }
  return (
    <img
      src={`https://assets.parqet.com/logos/symbol/${symbol}?format=png`}
      alt={symbol}
      width={size}
      height={size}
      className="rounded-full object-contain shrink-0 bg-white/5 p-0.5"
      onError={() => setError(true)}
    />
  );
}


// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtTime(s: string) {
  return format(new Date(s), "h:mm a · MMM d");
}

function timeInTrade(entryTime: string, exitTime?: string | null) {
  const end = exitTime ? new Date(exitTime) : new Date();
  const diffMs = end.getTime() - new Date(entryTime).getTime();
  if (diffMs < 30 * 60 * 1000) return "< 1 bar";
  return formatDistanceStrict(new Date(entryTime), end);
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface Signal {
  id: string;
  symbol: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  entryTime: string;
  exitTime?: string | null;
  exitPrice?: number | null;
  status: string;
  pnlPercent?: number | null;
  progressPercent?: number | null;
  currentPrice?: number | null;
  rsiAtEntry: number;
  tier: number;
  tierName: string;
  optionSignal?: OptionSignal | null;
}

// ─── Signal Card ──────────────────────────────────────────────────────────────

function SignalCard({ signal }: { signal: Signal }) {
  const isWon = signal.status === "won";
  const isLost = signal.status === "lost";
  const isActive = signal.status === "active";

  // pnlPercent is null for active signals — derive from currentPrice
  const pnl =
    signal.pnlPercent != null
      ? signal.pnlPercent
      : signal.currentPrice != null
        ? ((signal.currentPrice - signal.entryPrice) / signal.entryPrice) * 100
        : null;
  const currentOrExit = signal.exitPrice ?? signal.currentPrice;
  // Standard call contract comes straight from the backend — locked at fire time
  // and identical to the ticker-detail panel. We only derive display percentages
  // here; nothing about the contract (strike/expiry/entry) is recomputed client-side.
  const opt = signal.optionSignal;
  const optEst =
    opt && opt.optionEntryPrice != null && opt.optionEntryPrice > 0
      ? {
          contract: opt.contract,
          entryOptionPrice: opt.optionEntryPrice,
          currentOptionPrice: opt.estimatedCurrentPrice ?? null,
          currentGainPct:
            opt.estimatedCurrentPrice != null
              ? ((opt.estimatedCurrentPrice - opt.optionEntryPrice) / opt.optionEntryPrice) * 100
              : null,
          remainingGainPct: opt.estimatedGainPct ?? null,
          targetGainPct: opt.estimatedGainPct ?? 0,
        }
      : null;

  const borderColor = isWon
    ? "border-l-green-500"
    : isLost
      ? "border-l-red-500"
      : isActive
        ? "border-l-primary"
        : "border-l-muted-foreground/30";

  const pnlColor =
    pnl == null ? ""
    : pnl >= 0 ? "text-green-400"
    : "text-red-400";

  return (
    <div className={cn(
      "relative rounded-xl border border-border bg-card border-l-4 overflow-hidden transition-colors hover:bg-accent/10",
      borderColor
    )}>

      {/* ─── Header row ─── */}
      <div className="flex items-start justify-between gap-3 p-4 sm:p-5 pb-4">

        {/* Left: Logo + Symbol + time + badges */}
        <div className="flex items-center gap-3 min-w-0">
          <TickerLogo symbol={signal.symbol} size={48} />
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-1.5 mb-1.5">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded border border-green-600/50 text-green-400 bg-green-950/30">
                BUY
              </span>
              <TierBadge tier={signal.tier} tierName={signal.tierName} />
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-primary/30 text-primary/80 bg-primary/5 tracking-wide">
                SHARES
              </span>
              {optEst && (
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-amber-500/30 text-amber-400/80 bg-amber-500/5 tracking-wide">
                  CALL OPT
                </span>
              )}
            </div>
            {isActive ? (
              <Link href={`/tickers/${signal.symbol}`} className="hover:text-primary transition-colors block">
                <div className="font-mono font-black leading-none tracking-tighter text-4xl sm:text-6xl">
                  {signal.symbol}
                </div>
              </Link>
            ) : (
              <div className="font-mono font-black leading-none tracking-tighter text-4xl sm:text-6xl">
                {signal.symbol}
              </div>
            )}
          </div>
        </div>

        {/* Right: Status pill + P&L hero */}
        <div className="flex flex-col items-end gap-2 shrink-0 pt-0.5">
          {isActive && (
            <div className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-primary/15 border border-primary/30">
              <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary animate-pulse" />
              <span className="font-mono text-xs sm:text-sm font-bold text-primary tracking-widest">LIVE</span>
            </div>
          )}
          {isWon && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-950/50 border border-green-500/40">
              <Trophy className="w-3.5 h-3.5 text-green-400" />
              <span className="font-mono text-xs font-bold text-green-400 tracking-widest">TARGET HIT</span>
            </div>
          )}
          {isLost && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-950/50 border border-red-500/40">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
              <span className="font-mono text-xs font-bold text-red-400 tracking-widest">STOP HIT</span>
            </div>
          )}

          {/* P&L — the hero number */}
          {pnl != null && (
            <div className="text-right">
              <div className="font-mono text-[10px] text-muted-foreground tracking-widest mb-1">
                STOCK GAIN
              </div>
              <div className={cn(
                "font-mono font-black leading-none tracking-tighter",
                Math.abs(pnl) >= 100 ? "text-3xl sm:text-5xl"
                  : "text-4xl sm:text-6xl",
                pnlColor
              )}>
                {pnl > 0 ? "+" : ""}{pnl.toFixed(2)}%
              </div>
            </div>
          )}

          {/* Time in trade for closed signals */}
          {(isWon || isLost) && (
            <div className="font-mono text-xs text-muted-foreground tracking-wide">
              {timeInTrade(signal.entryTime, signal.exitTime)}
            </div>
          )}

          {/* Pending */}
          {signal.status === "pending" && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted/20 border border-border">
              <Clock className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="font-mono text-xs font-bold text-muted-foreground tracking-widest">PENDING</span>
            </div>
          )}
        </div>
      </div>

      {/* ─── Price grid ─── */}
      <div className="px-5 pb-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          <div className="bg-background/60 rounded-lg p-4">
            <div className="text-muted-foreground text-xs mb-2 tracking-wide">ENTRY PRICE</div>
            <div className="font-bold text-3xl">${signal.entryPrice.toFixed(2)}</div>
            <div className="font-mono text-[10px] text-muted-foreground/70 mt-1.5 tracking-wide">
              {fmtTime(signal.entryTime)}
            </div>
          </div>
          <div className="bg-background/60 rounded-lg p-4">
            <div className="text-muted-foreground text-xs mb-2 tracking-wide">
              {isActive ? "CURRENT PRICE" : "EXIT PRICE"}
            </div>
            <div className={cn(
              "font-bold text-3xl",
              isActive ? "animate-pulse text-foreground" : "",
              isWon ? "text-green-400" : isLost ? "text-red-400" : ""
            )}>
              {currentOrExit != null ? `$${currentOrExit.toFixed(2)}` : "—"}
            </div>
            {!isActive && signal.exitTime && (
              <div className="font-mono text-[10px] text-muted-foreground/70 mt-1.5 tracking-wide">
                {fmtTime(signal.exitTime)}
              </div>
            )}
          </div>
          <div className="bg-background/60 rounded-lg p-4">
            <div className="text-red-400/70 text-xs mb-2 tracking-wide">STOP LOSS</div>
            <div className="text-red-400 font-bold text-3xl">${signal.stopLoss.toFixed(2)}</div>
          </div>
          <div className="bg-background/60 rounded-lg p-4">
            <div className="text-green-400/70 text-xs mb-2 tracking-wide">TARGET</div>
            <div className="text-green-400 font-bold text-3xl">${signal.takeProfit.toFixed(2)}</div>
          </div>
        </div>
      </div>

      {/* ─── Progress bar (active only) ─── */}
      {isActive && signal.progressPercent != null && (
        <div className="px-5 pb-4">
          <div className="text-center font-mono font-bold text-primary text-lg mb-2 tracking-wide">
            {signal.progressPercent.toFixed(0)}% OF THE WAY TO TARGET
          </div>
          <div className="w-full h-3 bg-primary/15 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${Math.min(signal.progressPercent, 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* ─── Stop loss proximity warning ─── */}
      {isActive && signal.currentPrice != null && (() => {
        const distToSL = signal.currentPrice - signal.stopLoss;
        const totalSLDist = signal.entryPrice - signal.stopLoss;
        const ratio = totalSLDist > 0 ? distToSL / totalSLDist : 1;
        if (ratio >= 0.35) return null;
        const pctFromSL = ((signal.currentPrice - signal.stopLoss) / signal.stopLoss * 100).toFixed(1);
        return (
          <div className="mx-5 mb-4 flex items-start gap-3 bg-red-950/40 border border-red-500/40 rounded-xl px-4 py-3">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5 animate-pulse" />
            <div className="font-mono text-xs text-red-300 leading-relaxed">
              <span className="font-bold text-red-400">STOP LOSS PROXIMITY</span> — only {pctFromSL}% above stop.
              {ratio < 0.15
                ? " Consider closing position to protect capital."
                : " Monitor closely — stop is within striking distance."}
            </div>
          </div>
        );
      })()}

      {/* ─── Option card ─── */}
      {optEst && (
        <div className="mx-5 mb-5 bg-green-950/30 border border-green-500/25 rounded-xl px-5 py-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-green-400 shrink-0" />
            <span className="font-mono text-xs font-bold text-green-400/80 tracking-widest">
              CALL OPTION PLAY
            </span>
          </div>
          <div className="font-mono text-lg font-bold text-green-200 mb-4">{optEst.contract}</div>

          {/* 2-col on mobile, 3-col on sm+: Entry | Current | Gain/Loss (full-width on mobile) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 font-mono mb-3">
            <div className="bg-green-900/20 rounded-lg p-3 sm:p-4">
              <div className="text-green-400/60 text-[10px] sm:text-xs mb-1 tracking-wide">OPTION ENTRY</div>
              <div className="text-green-300 font-black text-2xl sm:text-3xl">${optEst.entryOptionPrice.toFixed(2)}</div>
              <div className="text-green-400/50 text-[10px] sm:text-xs mt-1">per contract</div>
            </div>
            <div className="bg-green-900/20 rounded-lg p-3 sm:p-4">
              <div className="text-green-400/60 text-[10px] sm:text-xs mb-1 tracking-wide">
                {isActive ? "OPTION NOW" : "AT EXIT"}
              </div>
              <div className={cn(
                "font-black text-2xl sm:text-3xl",
                isActive ? "animate-pulse" : "",
                optEst.currentOptionPrice != null
                  ? optEst.currentGainPct != null && optEst.currentGainPct >= 0
                    ? "text-green-300"
                    : "text-red-400"
                  : "text-muted-foreground"
              )}>
                {optEst.currentOptionPrice != null
                  ? `$${optEst.currentOptionPrice.toFixed(2)}`
                  : "—"}
              </div>
              <div className="text-green-400/50 text-[10px] sm:text-xs mt-1">per contract</div>
            </div>
            <div className={cn(
              "rounded-lg p-3 sm:p-4 col-span-2 sm:col-span-1",
              optEst.currentGainPct == null ? "bg-green-900/20" :
              optEst.currentGainPct >= 0 ? "bg-green-900/40 border border-green-500/30" : "bg-red-900/30 border border-red-500/30"
            )}>
              <div className="text-green-400/60 text-[10px] sm:text-xs mb-1 tracking-wide">OPTION GAIN/LOSS</div>
              {optEst.currentGainPct != null ? (
                <div className="flex items-baseline gap-3 sm:block">
                  <div className={cn(
                    "font-black text-2xl sm:text-3xl",
                    optEst.currentGainPct >= 0 ? "text-green-400" : "text-red-400"
                  )}>
                    {optEst.currentGainPct >= 0 ? "+" : ""}{optEst.currentGainPct.toFixed(1)}%
                  </div>
                  <div className="text-green-400/50 text-[10px] sm:text-xs sm:mt-1">on the option</div>
                </div>
              ) : (
                <div className="text-muted-foreground font-black text-2xl sm:text-3xl">—</div>
              )}
            </div>
          </div>

          {/* Target projection — remaining upside from NOW (active trades only) */}
          {isActive && (optEst.remainingGainPct != null ? (
            optEst.remainingGainPct <= 5 ? (
              <div className="bg-amber-900/30 border border-amber-500/40 rounded-lg px-4 py-3 flex items-start gap-3">
                <span className="text-amber-400 text-lg shrink-0">⚠</span>
                <div>
                  <div className="font-mono text-sm font-bold text-amber-300">
                    CONSIDER TAKING PROFITS
                  </div>
                  <div className="font-mono text-xs text-amber-400/70 mt-0.5">
                    Only {optEst.remainingGainPct > 0 ? `~+${optEst.remainingGainPct.toFixed(1)}%` : `~${optEst.remainingGainPct.toFixed(1)}%`} left to TP — you've captured the move. Theta decay continues.
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-green-900/10 rounded-lg px-4 py-3">
                <div className="font-mono text-[10px] text-green-400/60 tracking-wide mb-1">REMAINING TO TARGET</div>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="font-mono text-2xl sm:text-3xl font-black text-green-400">~+{optEst.remainingGainPct.toFixed(1)}%</span>
                  <span className="font-mono text-xs text-green-400/50">more on the option if stock hits target</span>
                </div>
              </div>
            )
          ) : optEst.targetGainPct > 0 ? (
            <div className="bg-green-900/10 rounded-lg px-4 py-3">
              <div className="font-mono text-[10px] text-green-400/60 tracking-wide mb-1">IF STOCK HITS TARGET</div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-mono text-2xl sm:text-3xl font-black text-green-400">~+{optEst.targetGainPct.toFixed(1)}%</span>
                <span className="font-mono text-xs text-green-400/50">total option gain from entry</span>
              </div>
            </div>
          ) : null)}
        </div>
      )}

      {/* SEE CURRENT CHART footer — completed signals only */}
      {(isWon || isLost) && (
        <Link
          href={`/tickers/${signal.symbol}`}
          className="flex items-center justify-between px-5 py-3 border-t border-border bg-background/40 hover:bg-accent/10 transition-colors group"
        >
          <span className="font-mono text-xs text-muted-foreground tracking-widest uppercase">
            This was a prior trade — click to see current chart
          </span>
          <span className="font-mono text-xs font-bold text-primary tracking-widest group-hover:translate-x-0.5 transition-transform">
            SEE CURRENT CHART →
          </span>
        </Link>
      )}

      {/* Corner ribbon */}
      {isWon && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[52px] border-r-[52px] border-t-green-500 border-r-transparent" />
      )}
      {isLost && (
        <div className="absolute top-0 right-0 w-0 h-0 border-t-[52px] border-r-[52px] border-t-red-500 border-r-transparent" />
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const BEST_PICKS_LIMIT = 5;

type FilterId = "best" | "active" | "won" | "lost" | "all";

const FILTERS: { id: FilterId; label: string; icon?: string }[] = [
  { id: "best",   label: "BEST PICKS",  icon: "★" },
  { id: "active", label: "ALL ACTIVE" },
  { id: "won",    label: "WON" },
  { id: "lost",   label: "LOST" },
  { id: "all",    label: "FULL LOG" },
];

/**
 * Score a signal for "Best Picks" ranking.
 * Rewards: making real progress toward target, positive P&L, high tier.
 * Penalises: near stop loss (< 10% of SL→entry range remaining), negative P&L.
 */
function bestPickScore(s: Signal): number {
  // Mirror the SignalCard proximity check: is the current price less than 10%
  // of the way from stop to entry? (i.e. almost stopped out)
  const nearStop =
    s.currentPrice != null &&
    s.entryPrice > s.stopLoss &&
    (s.currentPrice - s.stopLoss) / (s.entryPrice - s.stopLoss) < 0.10;
  if (nearStop) return -9999;

  const progress  = s.progressPercent ?? 0;   // 0–100: % of the way to TP
  const pnl       = s.pnlPercent      ?? 0;   // raw % gain from entry
  const tierBonus = (s.tier ?? 0) * 3;         // small tiebreaker (0–15)
  // Strongly reward forward progress; fall back to raw P&L when progress is 0
  return (progress > 0 ? progress * 2 : pnl) + tierBonus;
}

function smartCascade(signals: Signal[], limit: number): Signal[] {
  return [...signals].sort((a, b) => bestPickScore(b) - bestPickScore(a)).slice(0, limit);
}

export default function Signals() {
  const [filter, setFilter] = useState<FilterId>("best");

  // "best" and "active" both pull active signals; history tabs pull their own status
  const apiStatus = filter === "best" || filter === "active" ? "active"
    : filter === "all" ? undefined
    : filter;

  const { data: rawSignals, isLoading } = useListSignals(
    apiStatus ? { status: apiStatus } : {},
    { query: { queryKey: getListSignalsQueryKey(apiStatus ? { status: apiStatus } : {}), refetchInterval: 30000 } }
  );

  // Sort all views by tier DESC by default; "best" further cascades to top-N
  const signals = useMemo(() => {
    if (!rawSignals) return [];
    // Closed views (won/lost) read like a trade log: most-recently-EXITED first,
    // matching the ALL TRADES list. Active/best still lead with tier.
    if (filter === "won" || filter === "lost") {
      return [...rawSignals].sort(
        (a, b) =>
          new Date(b.exitTime ?? b.entryTime).getTime() -
          new Date(a.exitTime ?? a.entryTime).getTime()
      );
    }
    const sorted = [...rawSignals].sort(
      (a, b) => b.tier - a.tier || new Date(b.entryTime).getTime() - new Date(a.entryTime).getTime()
    );
    if (filter === "best") return smartCascade(sorted, BEST_PICKS_LIMIT);
    return sorted;
  }, [rawSignals, filter]);

  const subtitle =
    filter === "best"   ? `TOP ${BEST_PICKS_LIMIT} · WINNING SETUPS FIRST · NEAR-STOP EXCLUDED`
    : filter === "active" ? `${signals.length} LIVE · SORTED BY TIER`
    : filter === "won"    ? `${signals.length} WINNERS`
    : filter === "lost"   ? `${signals.length} LOSSES`
    : `${signals.length} TOTAL`;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tighter">BDT_SETUPS</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">{subtitle}</p>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "flex items-center gap-1.5 px-5 py-2 rounded-sm font-mono text-sm transition-colors whitespace-nowrap border focus-visible:outline-none",
              filter === f.id
                ? "bg-primary/20 border-primary text-primary font-bold"
                : "border-border text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground"
            )}
          >
            {f.icon && <span className="text-amber-400">{f.icon}</span>}
            {f.label}
          </button>
        ))}
      </div>

      {/* Best Picks banner */}
      {filter === "best" && !isLoading && signals.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-500/25 bg-amber-500/5 px-5 py-3">
          <span className="text-amber-400 text-lg">★</span>
          <div className="font-mono text-xs text-amber-300/80 leading-relaxed">
            <span className="font-bold text-amber-300">BEST PICKS</span> — Setups making the most progress toward target right now.
            Near-stop signals are excluded. Switch to <span className="text-primary cursor-pointer" onClick={() => setFilter("active")}>ALL ACTIVE</span> to see everything.
          </div>
        </div>
      )}

      {/* Cards */}
      <div className="space-y-4">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 w-full rounded-xl" />)
        ) : signals.length === 0 ? (
          <div className="py-20 text-center text-muted-foreground font-mono border border-dashed rounded-xl bg-card/50">
            {filter === "best" || filter === "active"
              ? "NO ACTIVE SETUPS · RUN FORCE SCAN TO DETECT"
              : "NO SETUPS FOUND"}
          </div>
        ) : (
          signals.map(signal => (
            <SignalCard key={signal.id} signal={signal as Signal} />
          ))
        )}
      </div>
    </div>
  );
}
