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

    // Conviction badge styling
    const score = signal.convictionScore ?? 0;
    const label = signal.convictionLabel ?? 'Low';
    const intensityStyle =
        score >= 80 ? { bg: 'bg-orange-500/15 border-orange-400/30', text: 'text-orange-300' } :
        score >= 60 ? { bg: 'bg-amber-500/15 border-amber-400/30',   text: 'text-amber-300'  } :
        score >= 40 ? { bg: 'bg-sky-500/15 border-sky-400/30',        text: 'text-sky-300'    } :
                      { bg: 'bg-zinc-700/30 border-zinc-500/40',      text: 'text-zinc-300'   };

    const hasOpposing = signal.opposingPremium > 0;

    return (
        <div className={`rounded-lg border ${accentClass} border-l-[3px] bg-card/30 overflow-hidden`}>
            {/* ── Card row — fixed columns on the right so every card aligns ── */}
            <div className={`flex items-center px-5 py-3.5 gap-4 ${headerBg}`}>

                {/* LEFT: identity — grows to fill remaining space */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="inline-flex items-center justify-center w-16 px-1 py-1 rounded border border-purple-500/30 bg-purple-500/10 text-purple-300 font-bold font-mono text-sm shrink-0 text-center">
                        {signal.symbol}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-bold tracking-widest uppercase border shrink-0 ${dirBg} ${dirColor}`}>
                        {isCall ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {isCall ? 'CALLS' : 'PUTS'}
                    </span>
                    <span className="font-mono text-sm text-foreground font-medium shrink-0">
                        {formatDate(signal.expiry)}
                        <span className={`ml-1.5 text-xs ${signal.dte <= 7 ? 'text-amber-400' : 'text-muted-foreground'}`}>{signal.dte}d</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono text-[10px] font-semibold shrink-0">
                        <Zap className="w-2.5 h-2.5" />{signal.sweepCount} sweeps
                    </span>
                </div>

                {/* RIGHT: fixed-width stat columns — always the same layout */}
                <div className="flex items-center gap-0 shrink-0">

                    {/* CONVICTION — 96px */}
                    <div className={`flex flex-col items-center justify-center w-24 px-2 py-1 rounded-md border mr-4 ${intensityStyle.bg}`}>
                        <span className={`font-mono text-[10px] uppercase tracking-widest ${intensityStyle.text} opacity-80`}>{label}</span>
                        <span className={`font-mono text-xl font-bold leading-tight ${intensityStyle.text}`}>{score}</span>
                    </div>

                    {/* PREMIUM — 88px */}
                    <div className="flex flex-col items-end justify-center w-22 mr-5">
                        <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Premium</span>
                        <span className={`text-lg font-bold font-mono ${dirColor}`}>{formatCurrencyShort(signal.dominantPremium)}</span>
                    </div>

                    {/* RATIO — 72px */}
                    <div className="flex flex-col items-end justify-center w-18 mr-5">
                        <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">C/P Ratio</span>
                        <span className={`font-mono text-sm font-bold ${dirColor}`}>
                            {signal.premiumRatio >= 99 ? '—' : `${signal.premiumRatio.toFixed(1)}:1`}
                        </span>
                    </div>

                    {/* VS OPPOSING — 72px, always present, empty when no opposing */}
                    <div className="flex flex-col items-end justify-center w-18 mr-5">
                        <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                            vs {isCall ? 'Puts' : 'Calls'}
                        </span>
                        <span className={`font-mono text-sm font-medium ${hasOpposing ? strikethroughClass : 'text-muted-foreground/40'}`}>
                            {hasOpposing ? formatCurrencyShort(signal.opposingPremium) : 'none'}
                        </span>
                    </div>

                    {/* STOCK — 72px */}
                    <div className="flex flex-col items-end justify-center w-18 mr-5">
                        <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Stock</span>
                        <span className="font-mono text-sm text-foreground">${signal.underlyingPrice.toFixed(2)}</span>
                    </div>

                    {/* IV — 56px */}
                    <div className="flex flex-col items-end justify-center w-14 mr-4">
                        <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Avg IV</span>
                        <span className="font-mono text-sm text-foreground">
                            {signal.avgIv != null ? `${(signal.avgIv * 100).toFixed(1)}%` : '—'}
                        </span>
                    </div>

                    {/* DETAILS — 40px */}
                    <button
                        onClick={() => setExpanded(!expanded)}
                        className="w-10 text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2 text-right"
                    >
                        {expanded ? 'hide' : 'more'}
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
                        {/* Column header row — widths mirror the fixed columns in SignalCard */}
                        <div className="flex items-center px-5 pb-1 gap-4 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 select-none">
                            {/* LEFT: identity — grows same as card */}
                            <div className="flex-1 min-w-0">Ticker / Expiry</div>
                            {/* RIGHT: fixed-width columns, exact match to card layout */}
                            <div className="flex items-center gap-0 shrink-0">
                                <div className="w-24 mr-4 text-center">Score</div>
                                <div className="w-22 mr-5 text-right">Premium</div>
                                <div className="w-18 mr-5 text-right">C/P Ratio</div>
                                <div className="w-18 mr-5 text-right">Vs Other</div>
                                <div className="w-18 mr-5 text-right">Stock</div>
                                <div className="w-14 mr-4 text-right">Avg IV</div>
                                <div className="w-10" />
                            </div>
                        </div>
                        {signals.map(s => (
                            <SignalCard key={`${s.symbol}-${s.expiry}-${s.direction}`} signal={s} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
