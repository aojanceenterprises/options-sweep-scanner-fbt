import React, { useState, useMemo } from 'react';
import { Link } from 'wouter';
import { useGetFlowSignals, getGetFlowSignalsQueryKey } from '@workspace/api-client-react';
import {
    RefreshCw, Activity, AlertCircle, TrendingUp, TrendingDown,
    Zap, Clock, DollarSign, BarChart2, Target, Star, Plus, X,
    ChevronDown, ChevronUp, Shield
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

interface SpreadInfoData {
    method: 'A' | 'B';
    structureType: 'vertical' | 'unknown-multi-leg';
    grossPremium: number;
    netPremium: number;
    isLong: boolean;
    partnerStrike: number;
    partnerContractTicker: string;
    ambiguous: boolean;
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
    detectedAt?: number | null;
    sweepStartMs?: number | null;
    sinceSource?: 'prints' | 'inferred' | null;
    dominantBurst?: BurstSummary | null;
    printStats?: PrintStats | null;
    isRetailDistributed?: boolean;
    blockPrintDollars?: number;
    blockVolumeDollars?: number;
    effectiveBlockVolumeDollars?: number;
    printsTruncated?: boolean;
    originDayISO?: string | null;
    // ── Spread detection ──────────────────────────────────────────────────
    spreadInfo?: SpreadInfoData | null;
    isSpreadShortLeg?: boolean;
    sweepConfirmed?: boolean;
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
    scoreBasis?: 'FULL' | 'PARTIAL' | null;
    chainTruncated?: boolean;
    firstSweepStartMs?: number | null;
    sinceSource?: 'prints' | 'inferred' | 'mixed' | null;
    isRetailDistributed?: boolean;
    blockPrintDollars?: number;
    blockVolumeDollars?: number;
    blockPct?: number;
    originDayISO?: string | null;
    sweepConfirmedCount?: number;
    contracts: ContractData[];
}

// ─── Browse filter config ─────────────────────────────────────────────────────

type BrowseFilter = 'score' | 'newest' | 'biggest' | 'active' | 'aggressive' | 'mylist';

interface FilterChipDef {
    id: BrowseFilter;
    label: string;
    icon: React.ReactNode;
}

const BROWSE_FILTERS: FilterChipDef[] = [
    { id: 'score',     label: 'Top Scored',    icon: <Shield className="w-3 h-3" /> },
    { id: 'newest',    label: 'Newest',         icon: <Clock className="w-3 h-3" /> },
    { id: 'biggest',   label: 'Biggest',        icon: <DollarSign className="w-3 h-3" /> },
    { id: 'active',    label: 'Most Active',    icon: <BarChart2 className="w-3 h-3" /> },
    { id: 'aggressive',label: 'Most Aggressive',icon: <Target className="w-3 h-3" /> },
    { id: 'mylist',    label: 'My List',        icon: <Star className="w-3 h-3" /> },
];

// ─── Time formatters ──────────────────────────────────────────────────────────

function formatScanTime(iso: string | undefined): string {
    if (!iso) return '';
    return new Date(iso).toLocaleTimeString('en-US', {
        hour: 'numeric', minute: '2-digit',
        hour12: true, timeZone: 'America/New_York',
    });
}

function formatDetectedDate(ms: number | null | undefined): string {
    if (!ms) return '—';
    const d = new Date(ms);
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

// ─── Score helpers ────────────────────────────────────────────────────────────

function scoreCls(score: number) {
    if (score >= 80) return 'bg-orange-500/15 border-orange-400/30 text-orange-300';
    if (score >= 60) return 'bg-amber-500/15  border-amber-400/30  text-amber-300';
    if (score >= 40) return 'bg-sky-500/15    border-sky-400/30    text-sky-300';
    return              'bg-zinc-700/30   border-zinc-500/40   text-zinc-300';
}

// ─── Top-5 Signal Card ────────────────────────────────────────────────────────
//
// Hero card: institutional line + score + since-time, PARTIAL badge visible.
// Expands to show full contract detail (sub-$50K contracts collapsed by default).

function TopSignalCard({ signal, rank }: { signal: SignalData; rank: number }) {
    const [expanded, setExpanded] = useState(false);

    const isCall    = signal.direction === 'call';
    const score     = signal.convictionScore ?? 0;
    const label     = signal.convictionLabel ?? 'Low';
    const isPartial = signal.scoreBasis === 'PARTIAL';

    const borderCls  = isCall ? 'border-l-emerald-500/70' : 'border-l-rose-500/70';
    const rowBg      = isCall ? 'bg-emerald-500/5'        : 'bg-rose-500/5';
    const dirColor   = isCall ? 'text-emerald-400'        : 'text-rose-400';
    const dirBg      = isCall
        ? 'bg-emerald-500/15 border-emerald-500/25'
        : 'bg-rose-500/15 border-rose-500/25';

    return (
        <div className={`rounded-xl border border-border/50 border-l-[3px] ${borderCls} overflow-hidden`}>
            {/* ── Main card body ── */}
            <button
                className={`w-full text-left ${rowBg} px-4 py-3.5 hover:brightness-110 transition-all`}
                onClick={() => setExpanded(e => !e)}
            >
                <div className="flex items-start gap-4">
                    {/* Rank + score block */}
                    <div className="flex flex-col items-center gap-1.5 shrink-0 w-14">
                        <span className="text-[10px] font-mono text-muted-foreground/40 tabular-nums">#{rank}</span>
                        <div className={`flex flex-col items-center justify-center rounded border px-2 py-1.5 w-full ${scoreCls(score)}`}>
                            <span className="font-mono text-[9px] uppercase tracking-widest opacity-70 leading-none mb-0.5">{label}</span>
                            <span className="font-mono text-xl font-bold leading-none">{score}</span>
                        </div>
                        {isPartial && (
                            <span className="text-[8px] font-mono uppercase tracking-wider text-amber-400/70 border border-amber-500/25 bg-amber-500/10 px-1 py-0.5 rounded leading-none">
                                PARTIAL
                            </span>
                        )}
                    </div>

                    {/* Core signal identity */}
                    <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded border border-purple-500/30 bg-purple-500/10 text-purple-300 font-bold font-mono text-sm">
                                {signal.symbol}
                            </span>
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase border ${dirBg} ${dirColor}`}>
                                {isCall ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                                {isCall ? 'Calls' : 'Puts'}
                            </span>
                            <span className="font-mono text-sm text-foreground font-medium">
                                {formatDate(signal.expiry)}
                                <span className={`ml-1.5 text-xs ${signal.dte <= 7 ? 'text-amber-400' : 'text-muted-foreground'}`}>{signal.dte}d</span>
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono text-[10px] font-semibold">
                                <Zap className="w-2.5 h-2.5" />{signal.sweepCount}
                            </span>
                        </div>

                        {/* ── Institutional line ── */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span className={`font-mono text-lg font-bold ${dirColor}`}>
                                {formatCurrencyShort(signal.dominantPremium)}
                            </span>
                            {signal.blockVolumeDollars != null && signal.blockVolumeDollars > 0 && (
                                <span className="font-mono text-xs text-emerald-400/80">
                                    {formatCurrencyShort(signal.blockVolumeDollars)} inst
                                    {signal.blockPct != null && ` · ${signal.blockPct.toFixed(0)}% block`}
                                </span>
                            )}
                            {signal.opposingPremium > 0 && (
                                <span className={`font-mono text-xs ${isCall ? 'text-rose-400/50' : 'text-emerald-400/50'}`}>
                                    vs {formatCurrencyShort(signal.opposingPremium)} {isCall ? 'put' : 'call'}
                                </span>
                            )}
                            {signal.isRetailDistributed && (
                                <span className="text-[9px] font-mono uppercase tracking-wider text-amber-400 border border-amber-500/25 bg-amber-500/8 px-1.5 py-0.5 rounded">
                                    ⚠ Retail dist.
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Since + expand */}
                    <div className="shrink-0 flex flex-col items-end gap-1.5">
                        <span className="font-mono text-xs text-muted-foreground/70 tabular-nums">
                            {formatDetectedDate(signal.firstSweepStartMs)}
                        </span>
                        {signal.originDayISO &&
                         signal.originDayISO !== new Date().toISOString().slice(0, 10) &&
                         signal.firstSweepStartMs != null &&
                         new Date(signal.firstSweepStartMs).toISOString().slice(0, 10) !== signal.originDayISO && (
                            <span className="font-mono text-[9px] text-zinc-600 tabular-nums">
                                built {formatDate(signal.originDayISO)}
                            </span>
                        )}
                        <span
                            title={signal.sinceSource === 'prints' ? 'From real trade prints' : signal.sinceSource === 'mixed' ? 'Some inferred' : 'Inferred from volume bars'}
                            className={`w-1.5 h-1.5 rounded-full ${
                                signal.sinceSource === 'prints' ? 'bg-emerald-400' :
                                signal.sinceSource === 'mixed'  ? 'bg-amber-400'   :
                                                                  'bg-zinc-600'
                            }`}
                        />
                        <span className="text-muted-foreground/40 mt-1">
                            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                    </div>
                </div>
            </button>

            {/* ── Expanded drill-down ── */}
            {expanded && (
                <ContractDrillDown signal={signal} />
            )}
        </div>
    );
}

// ─── Contract Drill-Down ──────────────────────────────────────────────────────
// Sub-$50K contracts collapsed behind a toggle. Shared by both TopSignalCard
// and the Browse SignalRow.

const SUB_FLOOR = 50_000; // collapse contracts below this approxPremium

function ContractDrillDown({ signal }: { signal: SignalData }) {
    const [showSub, setShowSub] = useState(false);

    const isCall    = signal.direction === 'call';
    const dirColor  = isCall ? 'text-emerald-400' : 'text-rose-400';

    const mainContracts = signal.contracts.filter(c => c.approxPremium >= SUB_FLOOR);
    const subContracts  = signal.contracts.filter(c => c.approxPremium < SUB_FLOOR);
    const displayContracts = showSub ? signal.contracts : mainContracts;

    return (
        <div className="border-t border-border/20 bg-black/20">
            {/* Integrity flags */}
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

            {/* Contract rows */}
            <div className="px-4 py-3">
                <div className="grid grid-cols-[1fr_100px_72px_72px_72px_72px_72px_96px] gap-x-4 mb-1.5 px-1">
                    {['Contract', 'Sweep / Inferred', 'Vol', 'OI', 'Spike', 'Last', 'Time Val', 'Premium'].map(h => (
                        <span key={h} className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 text-right first:text-left">{h}</span>
                    ))}
                </div>

                {displayContracts.map(c => {
                    const otm = c.otmPct != null
                        ? c.otmPct >  0.5 ? `+${c.otmPct.toFixed(1)}% OTM`
                        : c.otmPct < -0.5 ? `${c.otmPct.toFixed(1)}% ITM`
                        : 'ATM' : '';
                    const tv = c.timeValue ?? null;
                    const tvColor = tv === null ? 'text-muted-foreground' : tv >= 0.50 ? 'text-emerald-400' : tv >= 0.15 ? 'text-amber-400' : 'text-rose-400';
                    const sweepTime    = c.sweepStartMs ? formatDetectedDate(c.sweepStartMs) : null;
                    const inferredTime = c.detectedAt   ? formatDetectedDate(c.detectedAt)   : null;
                    const hasPrints    = c.sinceSource === 'prints';
                    const isSub        = c.approxPremium < SUB_FLOOR;

                    return (
                        <div
                            key={c.contractTicker}
                            className={`grid grid-cols-[1fr_100px_72px_72px_72px_72px_72px_96px] gap-x-4 items-start py-1.5 border-t border-border/10 px-1 ${isSub ? 'opacity-60' : ''}`}
                        >
                            <div className="font-mono text-xs text-foreground/80 flex flex-col gap-0.5">
                                <div className="flex gap-2 items-baseline">
                                    <span className="font-semibold">${c.strike}</span>
                                    {otm && <span className="text-muted-foreground text-[10px]">{otm}</span>}
                                    {c.isRetailDistributed && <span className="text-amber-400 text-[9px]">RETAIL</span>}
                                    {c.sweepConfirmed && (
                                        <span className="text-blue-400 text-[9px]" title="Exchange-confirmed ISO sweep">ISO✓</span>
                                    )}
                                    {/* Effective institutional volume — spread-netted or gross */}
                                    {(() => {
                                        const vol = c.effectiveBlockVolumeDollars ?? c.blockVolumeDollars;
                                        return vol != null && vol > 0 ? (
                                            <span className="text-emerald-400 text-[9px]">{formatCurrencyShort(vol)}</span>
                                        ) : null;
                                    })()}
                                </div>
                                {/* Spread tag — shown when this contract is a leg of a detected structure */}
                                {c.spreadInfo && (
                                    <div className={`flex gap-1.5 items-center text-[9px] ${c.isSpreadShortLeg ? 'text-rose-400/70' : 'text-violet-400'}`}>
                                        <span className="px-1 py-px rounded-sm border border-current font-semibold tracking-wide uppercase">
                                            {c.spreadInfo.structureType === 'vertical' ? 'SPREAD' : 'MULTI-LEG'}
                                        </span>
                                        <span className="text-muted-foreground">
                                            {c.isSpreadShortLeg
                                                ? `sold vs $${c.spreadInfo.partnerStrike} · gross ${formatCurrencyShort(c.spreadInfo.grossPremium)}`
                                                : `net ${formatCurrencyShort(c.spreadInfo.netPremium)} of ${formatCurrencyShort(c.spreadInfo.grossPremium)} spread`
                                            }
                                        </span>
                                        {c.spreadInfo.ambiguous && (
                                            <span className="text-zinc-500" title="Net direction ambiguous — 25% haircut applied">?</span>
                                        )}
                                        <span className="text-zinc-600 text-[8px]">
                                            {c.spreadInfo.method === 'A' ? 'exch-confirmed' : 'timing-inferred'}
                                        </span>
                                    </div>
                                )}
                            </div>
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

                {/* Sub-$50K toggle */}
                {subContracts.length > 0 && (
                    <button
                        onClick={() => setShowSub(s => !s)}
                        className="mt-2 w-full text-center text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground/70 transition-colors py-1 border-t border-border/10"
                    >
                        {showSub
                            ? `▲ hide ${subContracts.length} sub-$${(SUB_FLOOR / 1000).toFixed(0)}K contract${subContracts.length !== 1 ? 's' : ''}`
                            : `▼ show ${subContracts.length} sub-$${(SUB_FLOOR / 1000).toFixed(0)}K contract${subContracts.length !== 1 ? 's' : ''}`}
                    </button>
                )}
            </div>

            {/* Dominant burst summary */}
            {(() => {
                const lead = signal.contracts.find(c => c.sinceSource === 'prints' && c.dominantBurst);
                if (!lead?.dominantBurst || !lead.printStats) return null;
                const b  = lead.dominantBurst;
                const ps = lead.printStats;
                return (
                    <div className="mx-4 mb-3 p-3 rounded-lg border border-border/20 bg-zinc-900/40">
                        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-2">Dominant Sweep Burst</p>
                        <p className="font-mono text-xs text-foreground/80">
                            <span className="text-white font-semibold">{formatNumber(b.totalSize)}</span> contracts across{' '}
                            <span className="text-white font-semibold">{b.printCount}</span> prints on{' '}
                            <span className="text-white font-semibold">{b.distinctExchanges}</span> exchange{b.distinctExchanges !== 1 ? 's' : ''}{' '}
                            in <span className="text-white font-semibold">{b.durationSec}s</span> starting{' '}
                            <span className="text-emerald-400 font-semibold">{formatDetectedDate(b.startTimeMs)}</span>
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
    );
}

// ─── Browse Signal Row ────────────────────────────────────────────────────────
// Compact row for the Browse section. Same visual language as before,
// with sub-$50K collapse inside the drill-down.

const GRID = 'grid grid-cols-[1fr_72px_88px_100px_88px_88px_96px_72px_40px] items-center';

function SignalRow({ signal }: { signal: SignalData }) {
    const isCall = signal.direction === 'call';
    const [expanded, setExpanded] = useState(false);

    const borderCls  = isCall ? 'border-l-emerald-500/60' : 'border-l-rose-500/60';
    const rowBg      = isCall ? 'bg-emerald-500/5'        : 'bg-rose-500/5';
    const dirColor   = isCall ? 'text-emerald-400'        : 'text-rose-400';
    const dirBg      = isCall ? 'bg-emerald-500/15 border-emerald-500/25' : 'bg-rose-500/15 border-rose-500/25';
    const opposingColor = isCall ? 'text-rose-400/50' : 'text-emerald-400/50';

    const score = signal.convictionScore ?? 0;
    const label = signal.convictionLabel ?? 'Low';
    const isPartial = signal.scoreBasis === 'PARTIAL';
    const hasOpposing = signal.opposingPremium > 0;

    return (
        <div className={`rounded-lg border border-border/40 border-l-[3px] ${borderCls} overflow-hidden`}>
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
                    {isPartial && (
                        <span className="shrink-0 text-[8px] font-mono uppercase tracking-wider text-amber-400/60 border border-amber-500/20 bg-amber-500/8 px-1 py-0.5 rounded">
                            PART
                        </span>
                    )}
                </div>

                {/* Since */}
                <div className="text-right flex flex-col items-end gap-0.5">
                    <span className="font-mono text-xs text-muted-foreground/60 tabular-nums">
                        {formatDetectedDate(signal.firstSweepStartMs)}
                    </span>
                    {signal.originDayISO &&
                     signal.originDayISO !== new Date().toISOString().slice(0, 10) &&
                     signal.firstSweepStartMs != null &&
                     new Date(signal.firstSweepStartMs).toISOString().slice(0, 10) !== signal.originDayISO && (
                        <span className="font-mono text-[9px] text-zinc-600 tabular-nums">
                            built {formatDate(signal.originDayISO)}
                        </span>
                    )}
                    <span className={`w-1.5 h-1.5 rounded-full ${
                        signal.sinceSource === 'prints' ? 'bg-emerald-400' :
                        signal.sinceSource === 'mixed'  ? 'bg-amber-400'   :
                                                          'bg-zinc-600'
                    }`} />
                </div>

                {/* Score */}
                <div className={`inline-flex flex-col items-center justify-center rounded border px-2 py-1 ${scoreCls(score)}`}>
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
                    <button onClick={() => setExpanded(!expanded)} className="text-muted-foreground hover:text-foreground transition-colors">
                        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                </div>
            </div>

            {expanded && <ContractDrillDown signal={signal} />}
        </div>
    );
}

function BrowseColumnHeader() {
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

// ─── My List manager ──────────────────────────────────────────────────────────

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
        if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTicker(input); }
    }

    const suggestions = allSymbols.filter(s => !watchlist.includes(s)).slice(0, 20);

    return (
        <div className="mb-5 p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
            <p className="text-xs text-muted-foreground mb-3">
                Add tickers to see all qualifying order flow for your watchlist.
            </p>
            {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                    {suggestions.map(sym => (
                        <button key={sym} onClick={() => addTicker(sym)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border/50 bg-card/50 text-xs font-mono text-muted-foreground hover:text-foreground hover:border-emerald-500/40 hover:bg-emerald-500/10 transition-colors">
                            <Plus className="w-3 h-3" />{sym}
                        </button>
                    ))}
                </div>
            )}
            <div className="flex gap-2 mb-3">
                <input value={input} onChange={e => setInput(e.target.value.toUpperCase())} onKeyDown={handleKey}
                    placeholder="Type a ticker, press Enter"
                    className="flex-1 h-8 px-3 rounded-md border border-border bg-card/50 text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/50" />
                <Button size="sm" variant="outline" className="h-8 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10" onClick={() => addTicker(input)}>Add</Button>
            </div>
            {watchlist.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {watchlist.map(sym => (
                        <span key={sym} className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 font-mono text-xs font-semibold">
                            {sym}
                            <button onClick={() => removeTicker(sym)} className="text-emerald-400/60 hover:text-rose-400 transition-colors"><X className="w-3 h-3" /></button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

// Minimum score to "meet the bar" for the Top Signals hero section.
// A signal with score=0 has relSize=0 (r below FLOOR) — no measurable
// institutional premium relative to chain size. Never shown in the hero.
const TOP_SCORE_FLOOR = 1;
const TOP_CAP = 5;

export default function Signals() {
    const { data, isLoading, isError, refetch, isFetching } = useGetFlowSignals({
        query: {
            queryKey: getGetFlowSignalsQueryKey(),
            refetchInterval: 5 * 60 * 1000,
            refetchOnWindowFocus: false,
        }
    });

    const [browseFilter, setBrowseFilter] = useState<BrowseFilter>('score');
    const [watchlist, setWatchlist] = useState<string[]>(() => {
        try { return JSON.parse(localStorage.getItem(MY_LIST_KEY) ?? '[]'); } catch { return []; }
    });

    const allSignals: SignalData[] = data?.signals ?? [];
    const allSymbols = useMemo(() => [...new Set(allSignals.map(s => s.symbol))].sort(), [allSignals]);

    // ── Top 5: by v2 score, hard cap at TOP_CAP, no padding below TOP_SCORE_FLOOR ─
    const topSignals = useMemo(() =>
        [...allSignals]
            .filter(s => (s.convictionScore ?? 0) >= TOP_SCORE_FLOOR)
            .sort((a, b) => (b.convictionScore ?? 0) - (a.convictionScore ?? 0))
            .slice(0, TOP_CAP),
        [allSignals]
    );

    // ── Browse lists ───────────────────────────────────────────────────────────
    const browseLists = useMemo(() => {
        const score = [...allSignals]
            .sort((a, b) => (b.convictionScore ?? 0) - (a.convictionScore ?? 0));

        const newest = [...allSignals]
            .filter(s => s.dominantPremium >= 100_000)
            .sort((a, b) => a.dte - b.dte);

        const biggest = [...allSignals]
            .sort((a, b) => b.dominantPremium - a.dominantPremium);

        const active = [...allSignals]
            .sort((a, b) => b.sweepCount - a.sweepCount);

        const aggressive = [...allSignals]
            .filter(s => {
                if (s.premiumRatio < 2) return false;
                const otmPremium = s.contracts
                    .filter(c => c.otmPct != null && c.otmPct > 0)
                    .reduce((sum, c) => sum + c.approxPremium, 0);
                return otmPremium / s.dominantPremium >= 0.5;
            })
            .sort((a, b) => (b.convictionScore ?? 0) - (a.convictionScore ?? 0));

        const mylist = watchlist.length === 0
            ? []
            : [...allSignals]
                .filter(s => watchlist.includes(s.symbol))
                .sort((a, b) => (b.convictionScore ?? 0) - (a.convictionScore ?? 0));

        return { score, newest, biggest, active, aggressive, mylist };
    }, [allSignals, watchlist]);

    const activeBrowseList = browseLists[browseFilter];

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
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">High Conviction Order Flow</h1>
                        <p className="text-sm text-muted-foreground mt-1">
                            Institutional sweeps scored by relative chain size, concentration, and positioning.
                        </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                        <Button onClick={() => refetch()} disabled={isFetching || isLoading} variant="outline"
                            className="bg-card border-border hover:bg-card/80 hover:text-foreground h-9 px-4 text-sm">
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

                {/* ════════════════ TOP SIGNALS HERO ════════════════ */}
                <section className="mb-10">
                    <div className="flex items-baseline gap-3 mb-4">
                        <h2 className="text-base font-bold text-foreground tracking-tight">Today's Best Signals</h2>
                        {!isLoading && !isError && (
                            <span className="text-xs font-mono text-muted-foreground/50">
                                {topSignals.length < TOP_CAP
                                    ? `Only ${topSignals.length} met the bar today`
                                    : `Top ${TOP_CAP} by institutional flow score`}
                            </span>
                        )}
                    </div>

                    {isLoading ? (
                        <div className="flex flex-col gap-3">
                            {Array.from({ length: 3 }).map((_, i) => (
                                <div key={i} className="h-24 rounded-xl border border-border bg-card/20 animate-pulse" />
                            ))}
                        </div>
                    ) : isError ? (
                        <div className="flex flex-col items-center justify-center h-48 text-rose-500 rounded-xl border border-rose-500/20 bg-rose-500/5">
                            <AlertCircle className="w-10 h-10 mb-3 opacity-80" />
                            <p className="text-base font-medium">Failed to load signals</p>
                            <Button variant="outline" size="sm" className="mt-4 border-rose-500/30 text-rose-400 hover:bg-rose-500/10" onClick={() => refetch()}>
                                <RefreshCw className="w-3.5 h-3.5 mr-2" /> Try Again
                            </Button>
                        </div>
                    ) : topSignals.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-40 text-muted-foreground rounded-xl border border-border/30 bg-card/10">
                            <Activity className="w-8 h-8 mb-2 opacity-20" />
                            <p className="text-sm font-medium text-foreground/50">No signals met the bar today</p>
                            <p className="text-xs mt-1 opacity-50">Check back after market open or refresh.</p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-3">
                            {topSignals.map((s, i) => (
                                <TopSignalCard
                                    key={`${s.symbol}-${s.expiry}-${s.direction}`}
                                    signal={s}
                                    rank={i + 1}
                                />
                            ))}
                        </div>
                    )}
                </section>

                {/* ════════════════ BROWSE ════════════════ */}
                <section>
                    <div className="flex items-baseline gap-3 mb-4">
                        <h2 className="text-base font-bold text-foreground tracking-tight">Browse</h2>
                        {!isLoading && !isError && (
                            <span className="text-xs font-mono text-muted-foreground/50">
                                {allSignals.length} signals today
                            </span>
                        )}
                    </div>

                    {/* Filter chips */}
                    <div className="flex flex-wrap gap-2 mb-5">
                        {BROWSE_FILTERS.map(f => {
                            const isActive = f.id === browseFilter;
                            const count = browseLists[f.id].length;
                            return (
                                <button
                                    key={f.id}
                                    onClick={() => setBrowseFilter(f.id)}
                                    className={[
                                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-mono font-medium transition-all',
                                        isActive
                                            ? 'bg-primary/15 border-primary/40 text-primary'
                                            : 'border-border/50 bg-card/30 text-muted-foreground hover:border-border hover:text-foreground',
                                    ].join(' ')}
                                >
                                    {f.icon}
                                    {f.label}
                                    {!isLoading && (
                                        <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] ${
                                            isActive ? 'bg-primary/20 text-primary' : 'bg-muted/40 text-muted-foreground'
                                        }`}>
                                            {count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* My List manager */}
                    {browseFilter === 'mylist' && (
                        <MyListManager allSymbols={allSymbols} watchlist={watchlist} setWatchlist={setWatchlist} />
                    )}

                    {/* Browse list */}
                    {isLoading ? (
                        <div className="flex flex-col gap-2">
                            {Array.from({ length: 5 }).map((_, i) => (
                                <div key={i} className="h-14 rounded-lg border border-border bg-card/20 animate-pulse" />
                            ))}
                        </div>
                    ) : isError ? null : activeBrowseList.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-[220px] text-muted-foreground rounded-xl border border-border/30">
                            <Activity className="w-8 h-8 mb-2 opacity-20" />
                            <p className="text-sm font-medium text-foreground/60">
                                {browseFilter === 'mylist' && watchlist.length === 0
                                    ? 'Add tickers above to get started'
                                    : browseFilter === 'mylist'
                                    ? 'None of your tickers have qualifying signals right now'
                                    : 'No qualifying signals right now'}
                            </p>
                        </div>
                    ) : (
                        <>
                            <BrowseColumnHeader />
                            <div className="flex flex-col gap-2">
                                {activeBrowseList.map(s => (
                                    <SignalRow key={`${s.symbol}-${s.expiry}-${s.direction}`} signal={s} />
                                ))}
                            </div>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
}
