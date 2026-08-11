import React, { useState } from 'react';
import { Link } from 'wouter';
import { useGetFlowSignals, getGetFlowSignalsQueryKey } from '@workspace/api-client-react';
import { RefreshCw, Activity, AlertCircle, TrendingUp, TrendingDown, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatCurrencyShort(value: number) {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
    return `$${value.toFixed(0)}`;
}

function formatDate(dateStr: string) {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatNumber(n: number) {
    return new Intl.NumberFormat('en-US').format(n);
}

// ─── Signal Card ────────────────────────────────────────────────────────────

interface SignalCardProps {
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

function SignalCard({ signal }: SignalCardProps) {
    const isCall = signal.direction === 'call';
    const [expanded, setExpanded] = useState(false);

    const accentClass    = isCall ? 'border-emerald-500/40' : 'border-rose-500/40';
    const headerBg       = isCall ? 'bg-emerald-500/8'      : 'bg-rose-500/8';
    const dirColor       = isCall ? 'text-emerald-400'      : 'text-rose-400';
    const dirBg          = isCall ? 'bg-emerald-500/15 border-emerald-500/25' : 'bg-rose-500/15 border-rose-500/25';
    const ratioBg        = isCall ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20' : 'bg-rose-500/10 text-rose-300 border-rose-500/20';
    const strikethroughClass = isCall ? 'text-rose-400/50' : 'text-emerald-400/50';

    const ratioLabel = signal.opposingPremium > 0
        ? `${signal.premiumRatio.toFixed(1)}:1`
        : `${signal.sweepCount}× | no opposing`;

    // Conviction badge styling
    const score = signal.convictionScore ?? 0;
    const label = signal.convictionLabel ?? 'Low';
    const convictionStyle =
        score >= 80 ? { bg: 'bg-orange-500/15 border-orange-400/30', text: 'text-orange-300', dot: 'bg-orange-400' } :
        score >= 60 ? { bg: 'bg-amber-500/15 border-amber-400/30',   text: 'text-amber-300',  dot: 'bg-amber-400'  } :
        score >= 40 ? { bg: 'bg-sky-500/15 border-sky-400/30',        text: 'text-sky-300',    dot: 'bg-sky-400'    } :
                      { bg: 'bg-zinc-700/40 border-zinc-600/30',      text: 'text-zinc-400',   dot: 'bg-zinc-500'   };

    return (
        <div className={`rounded-lg border ${accentClass} border-l-[3px] bg-card/30 overflow-hidden`}>
            {/* Header row */}
            <div className={`flex items-center justify-between px-5 py-4 ${headerBg} border-b border-border/50`}>
                <div className="flex items-center gap-3">
                    {/* Ticker */}
                    <span className="inline-flex items-center justify-center px-3 py-1 rounded border border-purple-500/30 bg-purple-500/10 text-purple-300 font-bold font-mono text-base shadow-sm">
                        {signal.symbol}
                    </span>
                    {/* Direction badge */}
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-bold tracking-widest uppercase border ${dirBg} ${dirColor}`}>
                        {isCall
                            ? <TrendingUp className="w-3 h-3" />
                            : <TrendingDown className="w-3 h-3" />
                        }
                        {isCall ? 'CALLS' : 'PUTS'}
                    </span>
                    {/* Expiry */}
                    <span className="font-mono text-sm text-foreground font-medium">
                        {formatDate(signal.expiry)}
                        <span className={`ml-1.5 text-xs ${signal.dte <= 7 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                            {signal.dte}d
                        </span>
                    </span>
                    {/* Sweep count */}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono text-[11px] font-semibold">
                        <Zap className="w-2.5 h-2.5" />
                        {signal.sweepCount} sweeps
                    </span>
                </div>

                {/* Conviction + premium + ratio */}
                <div className="flex items-center gap-5">
                    {/* Conviction badge */}
                    <div className={`flex flex-col items-center px-3 py-1.5 rounded-md border ${convictionStyle.bg}`}>
                        <div className="flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${convictionStyle.dot}`} />
                            <span className={`font-mono text-xs uppercase tracking-widest ${convictionStyle.text}`}>{label}</span>
                        </div>
                        <span className={`font-mono text-xl font-bold leading-tight ${convictionStyle.text}`}>{score}</span>
                    </div>
                    <div className="text-right">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Premium</div>
                        <div className={`text-xl font-bold font-mono ${dirColor}`}>
                            {formatCurrencyShort(signal.dominantPremium)}
                        </div>
                    </div>
                    <div className={`px-3 py-1.5 rounded-md border font-mono text-sm font-bold ${ratioBg}`}>
                        {ratioLabel}
                    </div>
                    {signal.opposingPremium > 0 && (
                        <div className="text-right">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">vs {isCall ? 'Puts' : 'Calls'}</div>
                            <div className={`text-sm font-mono font-medium ${strikethroughClass}`}>
                                {formatCurrencyShort(signal.opposingPremium)}
                            </div>
                        </div>
                    )}
                    <div className="text-right">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Underlying</div>
                        <div className="text-sm font-mono text-foreground">${signal.underlyingPrice.toFixed(2)}</div>
                    </div>
                    {signal.avgIv != null && (
                        <div className="text-right">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">Avg IV</div>
                            <div className="text-sm font-mono text-foreground">{(signal.avgIv * 100).toFixed(1)}%</div>
                        </div>
                    )}
                    {/* Expand toggle */}
                    <button
                        onClick={() => setExpanded(!expanded)}
                        className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors ml-2 underline underline-offset-2"
                    >
                        {expanded ? 'hide' : 'details'}
                    </button>
                </div>
            </div>

            {/* Expanded contract rows */}
            {expanded && (
                <div className="px-5 py-3 border-t border-border/30">
                    <div className="grid grid-cols-[1fr_80px_80px_80px_80px_72px_100px] gap-x-4 mb-2 px-1">
                        {['Contract', 'Vol', 'OI', 'Spike', 'Last', 'Time Val', 'Premium'].map(h => (
                            <span key={h} className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground text-right first:text-left">{h}</span>
                        ))}
                    </div>
                    {signal.contracts.map(c => {
                        const otm = c.otmPct != null
                            ? c.otmPct > 0.5 ? `+${c.otmPct.toFixed(1)}% OTM`
                            : c.otmPct < -0.5 ? `${c.otmPct.toFixed(1)}% ITM`
                            : 'ATM'
                            : '';
                        const tv = c.timeValue ?? null;
                        // Time value health: green = substantial, amber = thin, red = near-zero
                        const tvColor = tv === null ? 'text-muted-foreground'
                            : tv >= 0.50 ? 'text-emerald-400'
                            : tv >= 0.15 ? 'text-amber-400'
                            : 'text-rose-400';
                        return (
                            <div key={c.contractTicker} className="grid grid-cols-[1fr_80px_80px_80px_80px_72px_100px] gap-x-4 items-center py-1.5 border-t border-border/20 px-1">
                                <div className="font-mono text-xs text-foreground/80 flex gap-2 items-baseline">
                                    <span className="font-semibold">${c.strike}</span>
                                    {otm && <span className="text-muted-foreground text-[10px]">{otm}</span>}
                                </div>
                                <span className="font-mono text-xs text-right">{formatNumber(c.dayVolume)}</span>
                                <span className="font-mono text-xs text-right text-muted-foreground">{formatNumber(c.openInterest)}</span>
                                <span className="font-mono text-xs text-right">
                                    <span className={`px-1.5 py-0.5 rounded-sm border text-[11px] ${
                                        c.spikeRatio >= 10
                                            ? 'bg-red-500/15 text-red-400 border-red-500/25'
                                            : c.spikeRatio >= 5
                                            ? 'bg-orange-500/15 text-orange-400 border-orange-500/25'
                                            : 'bg-amber-500/15 text-amber-400 border-amber-500/25'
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

// ─── Signals Page ────────────────────────────────────────────────────────────

export default function Signals() {
    const { data, isLoading, isError, refetch, isFetching } = useGetFlowSignals({
        query: {
            queryKey: getGetFlowSignalsQueryKey(),
            refetchInterval: 5 * 60 * 1000,
            refetchOnWindowFocus: false,
        }
    });

    const signals = data?.signals ?? [];
    const count = data?.count ?? 0;

    const callSignals = signals.filter(s => s.direction === 'call').length;
    const putSignals  = signals.filter(s => s.direction === 'put').length;

    return (
        <div className="min-h-[100dvh] bg-background text-foreground flex flex-col font-sans">
            {/* Tab nav */}
            <div className="border-b border-border bg-card/30 sticky top-0 z-20">
                <div className="max-w-[1400px] mx-auto px-4 md:px-6 lg:px-8 flex items-center h-12">
                    <Link
                        href="/"
                        className="px-5 h-full flex items-center text-sm font-mono font-medium border-b-2 border-transparent text-muted-foreground hover:text-foreground hover:border-border transition-colors"
                    >
                        Scanner
                    </Link>
                    <Link
                        href="/signals"
                        className="px-5 h-full flex items-center text-sm font-mono font-bold border-b-2 border-primary text-foreground"
                    >
                        Signals
                    </Link>
                </div>
            </div>

            <div className="flex-1 w-full p-4 md:p-6 lg:p-8 max-w-[1400px] mx-auto">

                {/* Page header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-6">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-3">
                            Signals
                        </h1>
                        <p className="text-sm text-muted-foreground font-mono mt-2">
                            Multi-sweep directional conviction · ≤ 30 DTE · ≥ 2:1 premium ratio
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
                    <div className="flex items-center gap-3 mb-6 flex-wrap">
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
                    <div className="flex flex-col gap-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="h-20 rounded-lg border border-border bg-card/20 animate-pulse" />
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
                    <div className="flex flex-col gap-3">
                        {signals.map(s => (
                            <SignalCard key={`${s.symbol}-${s.expiry}-${s.direction}`} signal={s} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
