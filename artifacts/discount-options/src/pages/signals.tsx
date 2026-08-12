import React, { useState } from 'react';
import { Link } from 'wouter';
import { useGetFlowSignals, getGetFlowSignalsQueryKey } from '@workspace/api-client-react';
import { RefreshCw, Activity, AlertCircle, TrendingUp, TrendingDown, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatCurrencyShort(value: number) {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000)     return `$${(value / 1_000).toFixed(0)}K`;
    return `$${value.toFixed(0)}`;
}

function formatDate(dateStr: string) {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatNumber(n: number) {
    return new Intl.NumberFormat('en-US').format(n);
}

// ─── Shared grid ─────────────────────────────────────────────────────────────
// Both the header row and each signal row use this identical grid template so
// columns are guaranteed to align — no manual width/margin matching needed.
//
// Columns: identity | score | premium | c/p ratio | vs other | stock | avg iv | expand
const GRID = 'grid grid-cols-[1fr_88px_100px_88px_88px_96px_72px_40px] items-center';

// ─── Signal Row ──────────────────────────────────────────────────────────────

interface SignalRowProps {
    signal: {
        symbol: string;
        expiry: string;
        dte: number;
        direction: 'call' | 'put';
        sweepCount: number;
        dominantPremium: number;
        opposingPremium: number;
        premiumRatio: number;
        underlyingPrice: number;
        avgIv?: number | null;
        convictionScore?: number | null;
        convictionLabel?: string | null;
        contracts: Array<{
            contractTicker: string;
            strike: number;
            contractType: string;
            dayVolume: number;
            openInterest: number;
            spikeRatio: number;
            approxPremium: number;
            lastPrice: number;
            timeValue?: number | null;
            otmPct?: number | null;
        }>;
    };
}

function SignalRow({ signal }: SignalRowProps) {
    const isCall = signal.direction === 'call';
    const [expanded, setExpanded] = useState(false);

    const accentBorder   = isCall ? 'border-l-emerald-500/60' : 'border-l-rose-500/60';
    const rowBg          = isCall ? 'bg-emerald-500/5'        : 'bg-rose-500/5';
    const dirColor       = isCall ? 'text-emerald-400'        : 'text-rose-400';
    const dirBg          = isCall ? 'bg-emerald-500/15 border-emerald-500/25' : 'bg-rose-500/15 border-rose-500/25';
    const opposingColor  = isCall ? 'text-rose-400/50'        : 'text-emerald-400/50';

    const score = signal.convictionScore ?? 0;
    const label = signal.convictionLabel ?? 'Low';
    const scoreBg   =
        score >= 80 ? 'bg-orange-500/15 border-orange-400/30 text-orange-300' :
        score >= 60 ? 'bg-amber-500/15  border-amber-400/30  text-amber-300'  :
        score >= 40 ? 'bg-sky-500/15    border-sky-400/30    text-sky-300'     :
                      'bg-zinc-700/30   border-zinc-500/40   text-zinc-300';

    const hasOpposing = signal.opposingPremium > 0;

    return (
        <div className={`rounded-lg border border-border/40 border-l-[3px] ${accentBorder} overflow-hidden`}>
            {/* ── Main row ── */}
            <div className={`${GRID} gap-x-4 px-4 py-3 ${rowBg}`}>

                {/* 1. Identity */}
                <div className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0 inline-flex items-center justify-center w-14 rounded border border-purple-500/30 bg-purple-500/10 text-purple-300 font-bold font-mono text-xs py-0.5 text-center">
                        {signal.symbol}
                    </span>
                    <span className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase border ${dirBg} ${dirColor}`}>
                        {isCall ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                        {isCall ? 'Calls' : 'Puts'}
                    </span>
                    <span className="font-mono text-sm text-foreground font-medium shrink-0">
                        {formatDate(signal.expiry)}
                        <span className={`ml-1.5 text-xs ${signal.dte <= 7 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                            {signal.dte}d
                        </span>
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono text-[10px] font-semibold">
                        <Zap className="w-2.5 h-2.5" />{signal.sweepCount}
                    </span>
                </div>

                {/* 2. Score */}
                <div className={`inline-flex flex-col items-center justify-center rounded border px-2 py-1 ${scoreBg}`}>
                    <span className="font-mono text-[9px] uppercase tracking-widest opacity-70 leading-none mb-0.5">{label}</span>
                    <span className="font-mono text-lg font-bold leading-none">{score}</span>
                </div>

                {/* 3. Premium */}
                <div className="text-right">
                    <span className={`font-mono text-base font-bold ${dirColor}`}>
                        {formatCurrencyShort(signal.dominantPremium)}
                    </span>
                </div>

                {/* 4. C/P Ratio */}
                <div className="text-right">
                    <span className={`font-mono text-sm font-semibold ${dirColor}`}>
                        {signal.premiumRatio >= 99 ? '—' : `${signal.premiumRatio.toFixed(1)}:1`}
                    </span>
                </div>

                {/* 5. Vs Other */}
                <div className="text-right">
                    <span className={`font-mono text-sm ${hasOpposing ? opposingColor : 'text-muted-foreground/30'}`}>
                        {hasOpposing ? formatCurrencyShort(signal.opposingPremium) : '—'}
                    </span>
                </div>

                {/* 6. Stock */}
                <div className="text-right">
                    <span className="font-mono text-sm text-foreground/80">
                        ${signal.underlyingPrice.toFixed(2)}
                    </span>
                </div>

                {/* 7. Avg IV */}
                <div className="text-right">
                    <span className="font-mono text-sm text-foreground/80">
                        {signal.avgIv != null ? `${(signal.avgIv * 100).toFixed(1)}%` : '—'}
                    </span>
                </div>

                {/* 8. Expand */}
                <div className="flex justify-end">
                    <button
                        onClick={() => setExpanded(!expanded)}
                        className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
                    >
                        {expanded ? 'hide' : 'more'}
                    </button>
                </div>
            </div>

            {/* ── Expanded contract detail ── */}
            {expanded && (
                <div className="px-4 py-3 border-t border-border/20 bg-black/20">
                    <div className="grid grid-cols-[1fr_72px_72px_72px_72px_72px_96px] gap-x-4 mb-1.5 px-1">
                        {['Contract', 'Vol', 'OI', 'Spike', 'Last', 'Time Val', 'Premium'].map(h => (
                            <span key={h} className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 text-right first:text-left">
                                {h}
                            </span>
                        ))}
                    </div>
                    {signal.contracts.map(c => {
                        const otm = c.otmPct != null
                            ? c.otmPct >  0.5 ? `+${c.otmPct.toFixed(1)}% OTM`
                            : c.otmPct < -0.5 ? `${c.otmPct.toFixed(1)}% ITM`
                            : 'ATM'
                            : '';
                        const tv = c.timeValue ?? null;
                        const tvColor =
                            tv === null   ? 'text-muted-foreground' :
                            tv >= 0.50    ? 'text-emerald-400'      :
                            tv >= 0.15    ? 'text-amber-400'        :
                                            'text-rose-400';
                        return (
                            <div
                                key={c.contractTicker}
                                className="grid grid-cols-[1fr_72px_72px_72px_72px_72px_96px] gap-x-4 items-center py-1.5 border-t border-border/10 px-1"
                            >
                                <div className="font-mono text-xs text-foreground/80 flex gap-2 items-baseline">
                                    <span className="font-semibold">${c.strike}</span>
                                    {otm && <span className="text-muted-foreground text-[10px]">{otm}</span>}
                                </div>
                                <span className="font-mono text-xs text-right">{formatNumber(c.dayVolume)}</span>
                                <span className="font-mono text-xs text-right text-muted-foreground">{formatNumber(c.openInterest)}</span>
                                <span className="font-mono text-xs text-right">
                                    <span className={`px-1.5 py-0.5 rounded-sm border text-[10px] ${
                                        c.spikeRatio >= 10 ? 'bg-red-500/15 text-red-400 border-red-500/25'         :
                                        c.spikeRatio >= 5  ? 'bg-orange-500/15 text-orange-400 border-orange-500/25' :
                                                             'bg-amber-500/15 text-amber-400 border-amber-500/25'
                                    }`}>
                                        {c.openInterest === 0 ? 'NEW' : `${c.spikeRatio.toFixed(1)}×`}
                                    </span>
                                </span>
                                <span className="font-mono text-xs text-right">${c.lastPrice.toFixed(2)}</span>
                                <span className={`font-mono text-xs text-right ${tvColor}`}>
                                    {tv !== null ? `$${tv.toFixed(2)}` : '—'}
                                </span>
                                <span className={`font-mono text-xs text-right font-medium ${dirColor}`}>
                                    {formatCurrencyShort(c.approxPremium)}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

// ─── Signals Page ─────────────────────────────────────────────────────────────

export default function Signals() {
    const { data, isLoading, isError, refetch, isFetching } = useGetFlowSignals({
        query: {
            queryKey: getGetFlowSignalsQueryKey(),
            refetchInterval: 5 * 60 * 1000,
            refetchOnWindowFocus: false,
        }
    });

    const signals    = data?.signals ?? [];
    const count      = data?.count ?? 0;
    const callSignals = signals.filter(s => s.direction === 'call').length;
    const putSignals  = signals.filter(s => s.direction === 'put').length;

    return (
        <div className="min-h-screen bg-background flex flex-col">
            {/* Nav */}
            <div className="border-b border-border bg-card/50 sticky top-0 z-10">
                <div className="flex h-12 items-center gap-0 px-6 max-w-[1400px] mx-auto w-full">
                    <Link href="/" className="px-5 h-full flex items-center text-sm font-mono text-muted-foreground hover:text-foreground transition-colors">
                        Scanner
                    </Link>
                    <Link href="/signals" className="px-5 h-full flex items-center text-sm font-mono font-bold border-b-2 border-primary text-foreground">
                        Signals
                    </Link>
                </div>
            </div>

            <div className="flex-1 w-full p-4 md:p-6 lg:p-8 max-w-[1400px] mx-auto">

                {/* Page header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-6">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">Signals</h1>
                        <p className="text-sm text-muted-foreground mt-1">
                            Unusual options flow clusters sorted by activity intensity
                        </p>
                    </div>
                    <Button
                        onClick={() => refetch()}
                        disabled={isFetching || isLoading}
                        variant="outline"
                        className="bg-card border-border hover:bg-card/80 hover:text-foreground h-10 px-4"
                    >
                        <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? 'animate-spin text-primary' : 'text-muted-foreground'}`} />
                        {isFetching ? 'Refreshing...' : 'Refresh'}
                    </Button>
                </div>

                {/* Summary chips */}
                {!isLoading && !isError && (
                    <div className="flex items-center gap-3 mb-5 flex-wrap">
                        <span className="px-3 py-1.5 rounded-md bg-card/50 border border-border font-mono text-sm">
                            <span className="text-muted-foreground">Signals: </span>
                            <span className="font-semibold text-foreground">{count}</span>
                        </span>
                        {callSignals > 0 && (
                            <span className="px-3 py-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 font-mono text-sm text-emerald-400">
                                {callSignals} bullish
                            </span>
                        )}
                        {putSignals > 0 && (
                            <span className="px-3 py-1.5 rounded-md bg-rose-500/10 border border-rose-500/20 font-mono text-sm text-rose-400">
                                {putSignals} bearish
                            </span>
                        )}
                    </div>
                )}

                {/* Content */}
                {isLoading ? (
                    <div className="flex flex-col gap-2">
                        {Array.from({ length: 5 }).map((_, i) => (
                            <div key={i} className="h-14 rounded-lg border border-border bg-card/20 animate-pulse" />
                        ))}
                    </div>
                ) : isError ? (
                    <div className="flex flex-col items-center justify-center h-[400px] text-rose-500">
                        <AlertCircle className="w-12 h-12 mb-4 opacity-80" />
                        <p className="text-lg font-medium tracking-tight">Failed to load signals</p>
                        <p className="text-sm text-rose-500/70 mt-1 mb-6">Could not reach the data provider.</p>
                        <Button variant="outline" className="border-rose-500/30 text-rose-400 hover:bg-rose-500/10" onClick={() => refetch()}>
                            <RefreshCw className="w-4 h-4 mr-2" /> Try Again
                        </Button>
                    </div>
                ) : signals.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-[400px] text-muted-foreground">
                        <Activity className="w-12 h-12 mb-4 opacity-20" />
                        <p className="text-lg font-medium text-foreground tracking-tight">No signals yet</p>
                        <p className="text-sm mt-1 max-w-sm text-center">
                            No tickers currently show multiple sweeps in the same direction with a 2:1 premium advantage within 30 days.
                        </p>
                    </div>
                ) : (
                    <div>
                        {/* Column header — same grid as SignalRow */}
                        <div className={`${GRID} gap-x-4 px-4 pb-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 select-none`}>
                            <span>Ticker / Expiry</span>
                            <span className="text-center">Score</span>
                            <span className="text-right">Premium</span>
                            <span className="text-right">C/P Ratio</span>
                            <span className="text-right">Vs Other</span>
                            <span className="text-right">Stock</span>
                            <span className="text-right">Avg IV</span>
                            <span />
                        </div>

                        {/* Signal rows */}
                        <div className="flex flex-col gap-2">
                            {signals.map(s => (
                                <SignalRow key={`${s.symbol}-${s.expiry}-${s.direction}`} signal={s} />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
