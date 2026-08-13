import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'wouter';
import { useGetFlowSignals, getGetFlowSignalsQueryKey } from '@workspace/api-client-react';
import {
    RefreshCw, Activity, AlertCircle, TrendingUp, TrendingDown,
    Zap, Clock, DollarSign, BarChart2, Target, Star, Plus, X,
    ChevronDown, ChevronUp
} from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatCurrencyShort(value: number) {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000)     return `$${(value / 1_000).toFixed(0)}K`;
    return `$${value.toFixed(0)}`;
}
function formatDate(dateStr: string) {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
function formatNumber(n: number) {
    return new Intl.NumberFormat('en-US').format(n);
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface BurstSummary {
    startTimeMs: number;
    endTimeMs: number;
    durationSec: number;
    totalSize: number;
    printCount: number;
    maxPrintSize: number;
    distinctExchanges: number;
    vwap: number;
    multiExchangeSimultaneous: boolean;
}

interface PrintStats {
    totalSize: number;
    printCount: number;
    avgPrintSize: number;
    maxPrintSize: number;
    pctVolumeFrom100Plus: number;
    pctVolumeFrom5Minus: number;
}

interface ContractData {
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
    detectedAt?: number | null;       // inferred (minute-bar peak) — fallback
    sweepStartMs?: number | null;     // trades-derived sweep start — primary
    sinceSource?: 'prints' | 'inferred' | null;
    dominantBurst?: BurstSummary | null;
    printStats?: PrintStats | null;
    isRetailDistributed?: boolean;
    blockPrintDollars?: number;   // dollar value of single largest print on this contract
    blockVolumeDollars?: number;  // sum of all ≥100-lot print dollars on this contract
    printsTruncated?: boolean;    // today's prints hit page cap — stats may be incomplete
    originDayISO?: string | null; // peak-volume date (when position was built)
}

interface SignalData {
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
    firstSweepStartMs?: number | null;  // ms epoch — earliest today's sweep start (renamed from latestDetectedAt)
    sinceSource?: 'prints' | 'inferred' | 'mixed' | null;
    isRetailDistributed?: boolean;      // premium-weighted: true when retail contracts >50% of dominant premium
    blockPrintDollars?: number;         // dollar value of single largest print (display — "biggest one")
    blockVolumeDollars?: number;        // SUM of all ≥100-lot print dollars across dominant contracts
    blockPct?: number;                  // blockVolumeDollars / dominantPremium × 100, clamped at 100
    originDayISO?: string | null;       // earliest peak-volume date (when position was originally built)
    contracts: ContractData[];
}

// ─── Category Config ──────────────────────────────────────────────────────────

type Category = 'newest' | 'biggest' | 'active' | 'aggressive' | 'mylist';

interface CategoryDef {
    id: Category;
    label: string;
    shortDesc: string;
    icon: React.ReactNode;
    color: {
        card: string;       // card bg + border when active
        text: string;       // label text when active
        badge: string;      // count badge
        accent: string;     // left border on signal rows
    };
}

const CATEGORIES: CategoryDef[] = [
    {
        id: 'newest',
        label: 'Newest',
        shortDesc: 'Most time-sensitive large sweeps',
        icon: <Clock className="w-4 h-4" />,
        color: {
            card:   'bg-cyan-500/10 border-cyan-400/40',
            text:   'text-cyan-300',
            badge:  'bg-cyan-500/20 text-cyan-300 border-cyan-400/30',
            accent: 'border-l-cyan-400/60',
        },
    },
    {
        id: 'biggest',
        label: 'Biggest',
        shortDesc: 'Largest net premium in one direction',
        icon: <DollarSign className="w-4 h-4" />,
        color: {
            card:   'bg-amber-500/10 border-amber-400/40',
            text:   'text-amber-300',
            badge:  'bg-amber-500/20 text-amber-300 border-amber-400/30',
            accent: 'border-l-amber-400/60',
        },
    },
    {
        id: 'active',
        label: 'Most Active',
        shortDesc: 'Highest number of sweeps in one direction',
        icon: <BarChart2 className="w-4 h-4" />,
        color: {
            card:   'bg-violet-500/10 border-violet-400/40',
            text:   'text-violet-300',
            badge:  'bg-violet-500/20 text-violet-300 border-violet-400/30',
            accent: 'border-l-violet-400/60',
        },
    },
    {
        id: 'aggressive',
        label: 'Most Aggressive',
        shortDesc: 'OTM sweeps with 2:1+ premium ratio',
        icon: <Target className="w-4 h-4" />,
        color: {
            card:   'bg-rose-500/10 border-rose-400/40',
            text:   'text-rose-300',
            badge:  'bg-rose-500/20 text-rose-300 border-rose-400/30',
            accent: 'border-l-rose-400/60',
        },
    },
    {
        id: 'mylist',
        label: 'My List',
        shortDesc: 'Signals filtered to your watchlist',
        icon: <Star className="w-4 h-4" />,
        color: {
            card:   'bg-emerald-500/10 border-emerald-400/40',
            text:   'text-emerald-300',
            badge:  'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
            accent: 'border-l-emerald-400/60',
        },
    },
];

// ─── Time formatter (ET) ──────────────────────────────────────────────────────
function formatScanTime(iso: string | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleTimeString('en-US', {
        hour: 'numeric', minute: '2-digit',
        hour12: true, timeZone: 'America/New_York',
    });
}

function formatDetectedDate(ms: number | null | undefined): string {
    if (!ms) return '—';
    const d = new Date(ms);

    // Check if timestamp has intraday precision (not midnight UTC = daily bar fallback)
    const minuteOfDay = d.getUTCHours() * 60 + d.getUTCMinutes();
    const hasTime = minuteOfDay !== 0;

    const etDateStr   = d.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
    const todayET     = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
    const yesterdayET = new Date(Date.now() - 86_400_000).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });

    const timeStr = hasTime
        ? d.toLocaleTimeString('en-US', {
            hour: 'numeric', minute: '2-digit', hour12: true,
            timeZone: 'America/New_York',
          }).replace(':00', '').replace(' AM', 'a').replace(' PM', 'p')
        : null;

    if (etDateStr === todayET) return timeStr ?? 'Today';
    if (etDateStr === yesterdayET) return timeStr ? `Yest ${timeStr}` : 'Yesterday';
    return timeStr ? `${etDateStr} ${timeStr}` : etDateStr;
}

// ─── Shared grid template (header + rows use same columns) ────────────────────
// Columns: identity | since | score | premium | c/p ratio | vs other | stock | avg iv | expand
const GRID = 'grid grid-cols-[1fr_72px_88px_100px_88px_88px_96px_72px_40px] items-center';

// ─── Signal Row ───────────────────────────────────────────────────────────────

function SignalRow({ signal, accentOverride }: { signal: SignalData; accentOverride?: string }) {
    const isCall = signal.direction === 'call';
    const [expanded, setExpanded] = useState(false);

    const defaultAccent  = isCall ? 'border-l-emerald-500/60' : 'border-l-rose-500/60';
    const accentBorder   = accentOverride ?? defaultAccent;
    const rowBg          = isCall ? 'bg-emerald-500/5'  : 'bg-rose-500/5';
    const dirColor       = isCall ? 'text-emerald-400'  : 'text-rose-400';
    const dirBg          = isCall ? 'bg-emerald-500/15 border-emerald-500/25' : 'bg-rose-500/15 border-rose-500/25';
    const opposingColor  = isCall ? 'text-rose-400/50'  : 'text-emerald-400/50';

    const score = signal.convictionScore ?? 0;
    const label = signal.convictionLabel ?? 'Low';
    const scoreCls =
        score >= 80 ? 'bg-orange-500/15 border-orange-400/30 text-orange-300' :
        score >= 60 ? 'bg-amber-500/15  border-amber-400/30  text-amber-300'  :
        score >= 40 ? 'bg-sky-500/15    border-sky-400/30    text-sky-300'     :
                      'bg-zinc-700/30   border-zinc-500/40   text-zinc-300';

    const hasOpposing = signal.opposingPremium > 0;

    return (
        <div className={`rounded-lg border border-border/40 border-l-[3px] ${accentBorder} overflow-hidden`}>
            <div className={`${GRID} gap-x-4 px-4 py-3 ${rowBg}`}>
                {/* Identity */}
                <div className="flex items-center gap-2 min-w-0">
                    <span className="shrink-0 inline-flex items-center justify-center w-14 rounded border border-purple-500/30 bg-purple-500/10 text-purple-300 font-bold font-mono text-xs py-0.5">
                        {signal.symbol}
                    </span>
                    <span className={`shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase border ${dirBg} ${dirColor}`}>
                        {isCall ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                        {isCall ? 'Calls' : 'Puts'}
                    </span>
                    <span className="font-mono text-sm text-foreground font-medium shrink-0">
                        {formatDate(signal.expiry)}
                        <span className={`ml-1.5 text-xs ${signal.dte <= 7 ? 'text-amber-400' : 'text-muted-foreground'}`}>{signal.dte}d</span>
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono text-[10px] font-semibold">
                        <Zap className="w-2.5 h-2.5" />{signal.sweepCount}
                    </span>
                </div>

                {/* Since — today's sweep start time with source indicator */}
                <div className="text-right flex flex-col items-end gap-0.5">
                    <span className="font-mono text-xs text-muted-foreground/60 tabular-nums">
                        {formatDetectedDate(signal.firstSweepStartMs)}
                    </span>
                    {/* origin date: shown when different from today AND the sweep time shown
                        is today's (if sweepStartMs is historical, the date is already visible). */}
                    {signal.originDayISO &&
                     signal.originDayISO !== new Date().toISOString().slice(0, 10) &&
                     signal.firstSweepStartMs != null &&
                     new Date(signal.firstSweepStartMs).toISOString().slice(0, 10) !== signal.originDayISO && (
                        <span className="font-mono text-[9px] text-zinc-600 tabular-nums">
                            built {formatDate(signal.originDayISO)}
                        </span>
                    )}
                    {/* dot: filled=prints, hollow=inferred, half=mixed */}
                    <span
                        title={signal.sinceSource === 'prints' ? 'From real trade prints' : signal.sinceSource === 'mixed' ? 'Some inferred' : 'Inferred from volume bars'}
                        className={`w-1.5 h-1.5 rounded-full ${
                            signal.sinceSource === 'prints'   ? 'bg-emerald-400' :
                            signal.sinceSource === 'mixed'    ? 'bg-amber-400'   :
                                                                'bg-zinc-600'
                        }`}
                    />
                </div>

                {/* Score */}
                <div className={`inline-flex flex-col items-center justify-center rounded border px-2 py-1 ${scoreCls}`}>
                    <span className="font-mono text-[9px] uppercase tracking-widest opacity-70 leading-none mb-0.5">{label}</span>
                    <span className="font-mono text-lg font-bold leading-none">{score}</span>
                </div>

                {/* Premium */}
                <div className="text-right">
                    <span className={`font-mono text-base font-bold ${dirColor}`}>{formatCurrencyShort(signal.dominantPremium)}</span>
                </div>

                {/* C/P Ratio */}
                <div className="text-right">
                    <span className={`font-mono text-sm font-semibold ${dirColor}`}>
                        {signal.premiumRatio >= 99 ? '—' : `${signal.premiumRatio.toFixed(1)}:1`}
                    </span>
                </div>

                {/* Vs Other */}
                <div className="text-right">
                    <span className={`font-mono text-sm ${hasOpposing ? opposingColor : 'text-muted-foreground/30'}`}>
                        {hasOpposing ? formatCurrencyShort(signal.opposingPremium) : '—'}
                    </span>
                </div>

                {/* Stock */}
                <div className="text-right">
                    <span className="font-mono text-sm text-foreground/80">${signal.underlyingPrice.toFixed(2)}</span>
                </div>

                {/* Avg IV */}
                <div className="text-right">
                    <span className="font-mono text-sm text-foreground/80">
                        {signal.avgIv != null ? `${(signal.avgIv * 100).toFixed(1)}%` : '—'}
                    </span>
                </div>

                {/* Expand */}
                <div className="flex justify-end">
                    <button
                        onClick={() => setExpanded(!expanded)}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                    >
                        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                </div>
            </div>

            {/* Expanded contract detail */}
            {expanded && (
                <div className="border-t border-border/20 bg-black/20">

                    {/* ── Integrity flags ── */}
                    {(signal.isRetailDistributed || (signal.blockPct != null && signal.blockPct >= 5)) && (
                        <div className="flex gap-2 px-4 pt-3 pb-0">
                            {signal.isRetailDistributed && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-300 font-mono text-[10px] uppercase tracking-wider">
                                    ⚠ Retail Distributed
                                </span>
                            )}
                            {signal.blockPct != null && signal.blockPct >= 5 && signal.blockVolumeDollars != null && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 font-mono text-[10px] uppercase tracking-wider">
                                    ✦ {formatCurrencyShort(signal.blockVolumeDollars)} institutional ({signal.blockPct.toFixed(0)}% of premium)
                                    {signal.blockPrintDollars != null && signal.blockVolumeDollars - signal.blockPrintDollars > signal.blockPrintDollars * 0.1 && (
                                        <span className="text-emerald-400/60 ml-1">· largest {formatCurrencyShort(signal.blockPrintDollars)}</span>
                                    )}
                                </span>
                            )}
                        </div>
                    )}

                    {/* ── Contract rows ── */}
                    <div className="px-4 py-3">
                        <div className="grid grid-cols-[1fr_100px_72px_72px_72px_72px_72px_96px] gap-x-4 mb-1.5 px-1">
                            {['Contract', 'Sweep / Inferred', 'Vol', 'OI', 'Spike', 'Last', 'Time Val', 'Premium'].map(h => (
                                <span key={h} className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 text-right first:text-left">{h}</span>
                            ))}
                        </div>
                        {signal.contracts.map(c => {
                            const otm = c.otmPct != null
                                ? c.otmPct >  0.5 ? `+${c.otmPct.toFixed(1)}% OTM`
                                : c.otmPct < -0.5 ? `${c.otmPct.toFixed(1)}% ITM`
                                : 'ATM' : '';
                            const tv = c.timeValue ?? null;
                            const tvColor = tv === null ? 'text-muted-foreground' : tv >= 0.50 ? 'text-emerald-400' : tv >= 0.15 ? 'text-amber-400' : 'text-rose-400';
                            const sweepTime    = c.sweepStartMs   ? formatDetectedDate(c.sweepStartMs)  : null;
                            const inferredTime = c.detectedAt     ? formatDetectedDate(c.detectedAt)    : null;
                            const hasPrints    = c.sinceSource === 'prints';
                            return (
                                <div key={c.contractTicker} className="grid grid-cols-[1fr_100px_72px_72px_72px_72px_72px_96px] gap-x-4 items-start py-1.5 border-t border-border/10 px-1">
                                    <div className="font-mono text-xs text-foreground/80 flex gap-2 items-baseline">
                                        <span className="font-semibold">${c.strike}</span>
                                        {otm && <span className="text-muted-foreground text-[10px]">{otm}</span>}
                                        {c.isRetailDistributed && <span className="text-amber-400 text-[9px]">RETAIL</span>}
                                        {c.blockVolumeDollars != null && c.blockVolumeDollars > 0 && (
                                            <span className="text-emerald-400 text-[9px]">{formatCurrencyShort(c.blockVolumeDollars)}</span>
                                        )}
                                    </div>
                                    {/* Side-by-side: prints-derived vs inferred — acceptance test column */}
                                    <div className="text-right">
                                        {hasPrints && sweepTime ? (
                                            <div className="flex flex-col items-end gap-0.5">
                                                <span className="font-mono text-[10px] text-emerald-400 tabular-nums">{sweepTime}</span>
                                                {inferredTime && inferredTime !== sweepTime && (
                                                    <span className="font-mono text-[9px] text-zinc-600 tabular-nums line-through">{inferredTime}</span>
                                                )}
                                            </div>
                                        ) : (
                                            <span className="font-mono text-[10px] text-zinc-500 tabular-nums">{inferredTime ?? '—'}</span>
                                        )}
                                    </div>
                                    <span className="font-mono text-xs text-right">{formatNumber(c.dayVolume)}</span>
                                    <span className="font-mono text-xs text-right text-muted-foreground">{formatNumber(c.openInterest)}</span>
                                    <span className="font-mono text-xs text-right">
                                        <span className={`px-1.5 py-0.5 rounded-sm border text-[10px] ${
                                            c.spikeRatio >= 10 ? 'bg-red-500/15 text-red-400 border-red-500/25' :
                                            c.spikeRatio >= 5  ? 'bg-orange-500/15 text-orange-400 border-orange-500/25' :
                                                                 'bg-amber-500/15 text-amber-400 border-amber-500/25'
                                        }`}>
                                            {c.openInterest === 0 ? 'NEW' : `${c.spikeRatio.toFixed(1)}×`}
                                        </span>
                                    </span>
                                    <span className="font-mono text-xs text-right">${c.lastPrice.toFixed(2)}</span>
                                    <span className={`font-mono text-xs text-right ${tvColor}`}>{tv !== null ? `$${tv.toFixed(2)}` : '—'}</span>
                                    <span className={`font-mono text-xs text-right font-medium ${dirColor}`}>{formatCurrencyShort(c.approxPremium)}</span>
                                </div>
                            );
                        })}
                    </div>

                    {/* ── Dominant burst summary (first contract that has prints data) ── */}
                    {(() => {
                        const lead = signal.contracts.find(c => c.sinceSource === 'prints' && c.dominantBurst);
                        if (!lead?.dominantBurst || !lead.printStats) return null;
                        const b  = lead.dominantBurst;
                        const ps = lead.printStats;
                        const startLabel = formatDetectedDate(b.startTimeMs);
                        return (
                            <div className="mx-4 mb-3 p-3 rounded-lg border border-border/20 bg-zinc-900/40">
                                <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-2">Dominant Sweep Burst</p>
                                <p className="font-mono text-xs text-foreground/80">
                                    <span className="text-white font-semibold">{formatNumber(b.totalSize)}</span> contracts across{' '}
                                    <span className="text-white font-semibold">{b.printCount}</span> prints on{' '}
                                    <span className="text-white font-semibold">{b.distinctExchanges}</span> exchange{b.distinctExchanges !== 1 ? 's' : ''}{' '}
                                    in <span className="text-white font-semibold">{b.durationSec}s</span> starting{' '}
                                    <span className="text-emerald-400 font-semibold">{startLabel}</span>
                                    {b.multiExchangeSimultaneous && (
                                        <span className="ml-2 px-1.5 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[9px] uppercase tracking-wider">
                                            Intermarket
                                        </span>
                                    )}
                                </p>
                                <div className="mt-2 flex gap-4 text-[10px] font-mono text-muted-foreground/60">
                                    <span>avg print <span className="text-foreground/70">{ps.avgPrintSize.toFixed(1)}</span></span>
                                    <span>max <span className="text-foreground/70">{formatNumber(ps.maxPrintSize)}</span></span>
                                    <span>≥100-lot <span className={ps.pctVolumeFrom100Plus >= 50 ? 'text-emerald-400' : 'text-foreground/70'}>{ps.pctVolumeFrom100Plus.toFixed(0)}%</span></span>
                                    <span>≤5-lot <span className={ps.pctVolumeFrom5Minus >= 60 ? 'text-amber-400' : 'text-foreground/70'}>{ps.pctVolumeFrom5Minus.toFixed(0)}%</span></span>
                                    <span>vwap <span className="text-foreground/70">${b.vwap.toFixed(2)}</span></span>
                                </div>
                            </div>
                        );
                    })()}
                </div>
            )}
        </div>
    );
}

// ─── Column header ─────────────────────────────────────────────────────────────

function ColumnHeader() {
    return (
        <div className={`${GRID} gap-x-4 px-4 pb-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 select-none`}>
            <span>Ticker / Expiry</span>
            <span className="text-right">Since</span>
            <span className="text-center">Score</span>
            <span className="text-right">Premium</span>
            <span className="text-right">C/P Ratio</span>
            <span className="text-right">Vs Other</span>
            <span className="text-right">Stock</span>
            <span className="text-right">Avg IV</span>
            <span />
        </div>
    );
}

// ─── My List ticker input ─────────────────────────────────────────────────────

const MY_LIST_KEY = 'hcof_mylist_v1';

function MyListManager({
    allSymbols,
    watchlist,
    setWatchlist,
}: {
    allSymbols: string[];
    watchlist: string[];
    setWatchlist: (v: string[]) => void;
}) {
    const [input, setInput] = useState('');

    function addTicker(raw: string) {
        const ticker = raw.toUpperCase().trim();
        if (!ticker || watchlist.includes(ticker)) return;
        const next = [...watchlist, ticker];
        setWatchlist(next);
        localStorage.setItem(MY_LIST_KEY, JSON.stringify(next));
        setInput('');
    }

    function removeTicker(ticker: string) {
        const next = watchlist.filter(t => t !== ticker);
        setWatchlist(next);
        localStorage.setItem(MY_LIST_KEY, JSON.stringify(next));
    }

    function handleKey(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            addTicker(input);
        }
    }

    // Tickers with active signals (for quick-add suggestions)
    const suggestions = allSymbols.filter(s => !watchlist.includes(s)).slice(0, 20);

    return (
        <div className="mb-5 p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
            <p className="text-xs text-muted-foreground mb-3">
                Add tickers to see all qualifying order flow for your watchlist. Tap a suggestion or type any ticker.
            </p>

            {/* Quick-add from active signals */}
            {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                    {suggestions.map(sym => (
                        <button
                            key={sym}
                            onClick={() => addTicker(sym)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border/50 bg-card/50 text-xs font-mono text-muted-foreground hover:text-foreground hover:border-emerald-500/40 hover:bg-emerald-500/10 transition-colors"
                        >
                            <Plus className="w-3 h-3" />{sym}
                        </button>
                    ))}
                </div>
            )}

            {/* Text input */}
            <div className="flex gap-2 mb-3">
                <input
                    value={input}
                    onChange={e => setInput(e.target.value.toUpperCase())}
                    onKeyDown={handleKey}
                    placeholder="Type a ticker, press Enter"
                    className="flex-1 h-8 px-3 rounded-md border border-border bg-card/50 text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/50"
                />
                <Button
                    size="sm"
                    variant="outline"
                    className="h-8 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                    onClick={() => addTicker(input)}
                >
                    Add
                </Button>
            </div>

            {/* Watchlist chips */}
            {watchlist.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {watchlist.map(sym => (
                        <span
                            key={sym}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 font-mono text-xs font-semibold"
                        >
                            {sym}
                            <button
                                onClick={() => removeTicker(sym)}
                                className="text-emerald-400/60 hover:text-rose-400 transition-colors"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function Signals() {
    const { data, isLoading, isError, refetch, isFetching } = useGetFlowSignals({
        query: {
            queryKey: getGetFlowSignalsQueryKey(),
            refetchInterval: 5 * 60 * 1000,
            refetchOnWindowFocus: false,
        }
    });

    const [activeCategory, setActiveCategory] = useState<Category>('biggest');
    const [watchlist, setWatchlist] = useState<string[]>(() => {
        try { return JSON.parse(localStorage.getItem(MY_LIST_KEY) ?? '[]'); } catch { return []; }
    });

    const allSignals: SignalData[] = data?.signals ?? [];
    const allSymbols = useMemo(() => [...new Set(allSignals.map(s => s.symbol))].sort(), [allSignals]);

    // ── Per-category sorted/filtered lists ────────────────────────────────────
    const lists = useMemo(() => {
        const newest = [...allSignals]
            .filter(s => s.dominantPremium >= 100_000)  // must be large
            .sort((a, b) => a.dte - b.dte)               // shortest DTE first = most urgent
            .slice(0, 10);

        const biggest = [...allSignals]
            .sort((a, b) => b.dominantPremium - a.dominantPremium)
            .slice(0, 10);

        const active = [...allSignals]
            .sort((a, b) => b.sweepCount - a.sweepCount)
            .slice(0, 10);

        const aggressive = [...allSignals]
            .filter(s => {
                // Must have at least 2:1 ratio
                if (s.premiumRatio < 2) return false;
                // Dominant contracts should be primarily OTM
                const otmPremium = s.contracts
                    .filter(c => c.otmPct != null && c.otmPct > 0)
                    .reduce((sum, c) => sum + c.approxPremium, 0);
                return otmPremium / s.dominantPremium >= 0.5;
            })
            .sort((a, b) => (b.convictionScore ?? 0) - (a.convictionScore ?? 0))
            .slice(0, 10);

        const mylist = watchlist.length === 0
            ? []
            : [...allSignals]
                .filter(s => watchlist.includes(s.symbol))
                .sort((a, b) => (b.convictionScore ?? 0) - (a.convictionScore ?? 0));

        return { newest, biggest, active, aggressive, mylist };
    }, [allSignals, watchlist]);

    // Counts for badges
    const counts: Record<Category, number> = {
        newest:     lists.newest.length,
        biggest:    lists.biggest.length,
        active:     lists.active.length,
        aggressive: lists.aggressive.length,
        mylist:     lists.mylist.length,
    };

    const activeDef   = CATEGORIES.find(c => c.id === activeCategory)!;
    const activeList  = lists[activeCategory];

    // ── Category descriptions (shown under the active tab) ───────────────────
    const DESCRIPTIONS: Record<Category, string> = {
        newest:     'Top 10 signals with the shortest time to expiry — these sweeps are most urgent and time-sensitive.',
        biggest:    'Top 10 by total net premium committed in one direction. Dollar conviction speaks loudest.',
        active:     'Top 10 by number of individual sweeps. Broad chain-wide activity signals more than a single large print.',
        aggressive: 'Top 10 OTM sweeps where the dominant side has at least 2× the opposing premium — bets on a meaningful move.',
        mylist:     watchlist.length === 0
            ? 'Add tickers below to see all qualifying order flow across your personal watchlist.'
            : `Showing all qualifying signals for ${watchlist.join(', ')}.`,
    };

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
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-7">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">High Conviction Order Flow</h1>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                        <Button
                            onClick={() => refetch()}
                            disabled={isFetching || isLoading}
                            variant="outline"
                            className="bg-card border-border hover:bg-card/80 hover:text-foreground h-9 px-4 text-sm"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 mr-2 ${isFetching ? 'animate-spin text-primary' : 'text-muted-foreground'}`} />
                            {isFetching ? 'Refreshing…' : 'Refresh'}
                        </Button>
                        {data?.scannedAt && !isFetching && (
                            <span className="text-[11px] font-mono text-muted-foreground/50">
                                as of {formatScanTime(data.scannedAt)} ET
                            </span>
                        )}
                    </div>
                </div>

                {/* ── Category cards ── */}
                <div className="grid grid-cols-5 gap-3 mb-6">
                    {CATEGORIES.map(cat => {
                        const isActive = cat.id === activeCategory;
                        return (
                            <button
                                key={cat.id}
                                onClick={() => setActiveCategory(cat.id)}
                                className={[
                                    'flex flex-col items-start gap-2 p-3.5 rounded-xl border text-left transition-all',
                                    isActive
                                        ? `${cat.color.card} shadow-sm`
                                        : 'border-border/40 bg-card/30 hover:bg-card/60 hover:border-border/70',
                                ].join(' ')}
                            >
                                {/* Icon + count */}
                                <div className="flex items-center justify-between w-full">
                                    <span className={isActive ? cat.color.text : 'text-muted-foreground'}>
                                        {cat.icon}
                                    </span>
                                    {!isLoading && (
                                        <span className={[
                                            'text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full border',
                                            isActive ? cat.color.badge : 'bg-muted/30 text-muted-foreground border-border/40',
                                        ].join(' ')}>
                                            {counts[cat.id]}
                                        </span>
                                    )}
                                </div>

                                {/* Label */}
                                <div>
                                    <p className={`font-semibold text-sm leading-tight ${isActive ? cat.color.text : 'text-foreground/70'}`}>
                                        {cat.label}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground/60 mt-0.5 leading-snug hidden lg:block">
                                        {cat.shortDesc}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* ── Active category description ── */}
                <p className="text-[13px] text-muted-foreground mb-4 leading-relaxed">
                    {DESCRIPTIONS[activeCategory]}
                </p>

                {/* ── Content ── */}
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
                ) : (
                    <>
                        {/* My List manager */}
                        {activeCategory === 'mylist' && (
                            <MyListManager
                                allSymbols={allSymbols}
                                watchlist={watchlist}
                                setWatchlist={setWatchlist}
                            />
                        )}

                        {activeList.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-[280px] text-muted-foreground rounded-xl border border-border/30">
                                <Activity className="w-10 h-10 mb-3 opacity-20" />
                                <p className="text-base font-medium text-foreground/60">
                                    {activeCategory === 'mylist' && watchlist.length === 0
                                        ? 'Add tickers above to get started'
                                        : activeCategory === 'mylist'
                                        ? 'None of your tickers have qualifying signals right now'
                                        : 'No qualifying signals right now'}
                                </p>
                                <p className="text-sm mt-1 text-center max-w-xs opacity-60">
                                    Check back after market open or refresh for the latest flow data.
                                </p>
                            </div>
                        ) : (
                            <>
                                <ColumnHeader />
                                <div className="flex flex-col gap-2">
                                    {activeList.map(s => (
                                        <SignalRow
                                            key={`${s.symbol}-${s.expiry}-${s.direction}`}
                                            signal={s}
                                            accentOverride={activeDef.color.accent}
                                        />
                                    ))}
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
