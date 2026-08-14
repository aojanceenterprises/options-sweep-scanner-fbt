import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { RefreshCw, ChevronRight, ChevronDown, Info, Clock, Activity, AlertCircle, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PrintDetail {
    timeMs: number;
    size: number;
    price: number;
    notionalDollars: number;
    exchangeId: number;
    conditionCategory: string;
    conditions: number[];
    isCancelCorrection: boolean;
}

interface OrderRow {
    orderKey: string;
    kind: 'burst' | 'structure';
    burstStartMs: number;
    symbol: string;
    contractTicker: string;
    contractType: 'call' | 'put';
    strike: number;
    expiry: string;
    dte: number;
    otmPct: number | null;
    underlyingPrice: number;
    orderSize: number;
    orderDollars: number;
    grossDollars?: number;
    partnerStrike?: number;
    printCount: number;
    distinctExchanges: number;
    tags: string[];
    priorOI: number;
    dayVolume: number;
    tPlus1Status: 'awaiting' | 'opened' | 'churned';
    tPlus1OiDelta: number | null;
    prints: PrintDetail[];
    tradingDate: string;
}

interface OrdersData {
    orders: OrderRow[];
    scannedAt: string;
    count: number;
    etDate: string;
}

// ─── Chain-sweep grouping ─────────────────────────────────────────────────────

const CHAIN_SWEEP_WINDOW_MS = 90_000; // 90 seconds
const CHAIN_SWEEP_MIN_SIZE  = 5;      // minimum qualifying order rows

interface ChainSweepGroup {
    groupKey:              string;
    symbol:                string;
    members:               OrderRow[];
    windowStartMs:         number;
    windowDurationMs:      number;
    totalNotional:         number;
    largestMemberNotional: number;
    strikeRange:           { min: number; max: number };
    expiry:                string | 'multi-expiry';
    contractType:          'call' | 'put' | 'mixed';
    isoCount:              number;   // members tagged SWEEP
    hasSpread:             boolean;  // any member is a structure
    tPlus1Rollup:          'awaiting' | 'opened' | 'churned' | 'mixed';
    tradingDate:           string;
}

type DisplayItem =
    | { kind: 'group'; group: ChainSweepGroup }
    | { kind: 'order'; order: OrderRow };

function buildGroup(symbol: string, members: OrderRow[]): ChainSweepGroup {
    const windowStartMs         = Math.min(...members.map(m => m.burstStartMs));
    const windowEndMs           = Math.max(...members.map(m => m.burstStartMs));
    const totalNotional         = members.reduce((s, m) => s + m.orderDollars, 0);
    const largestMemberNotional = Math.max(...members.map(m => m.orderDollars));
    const strikes               = members.map(m => m.strike);
    const expiries              = [...new Set(members.map(m => m.expiry))];
    const types                 = [...new Set(members.map(m => m.contractType))];

    // T+1 rollup: OPENED if ≥ 70% of notional confirmed opened, CHURNED if ≥ 70% churned
    const openedNotional  = members.filter(m => m.tPlus1Status === 'opened').reduce((s, m) => s + m.orderDollars, 0);
    const churnedNotional = members.filter(m => m.tPlus1Status === 'churned').reduce((s, m) => s + m.orderDollars, 0);
    const awaitingAll     = members.every(m => m.tPlus1Status === 'awaiting');
    let tPlus1Rollup: ChainSweepGroup['tPlus1Rollup'] = 'awaiting';
    if (!awaitingAll) {
        if      (openedNotional  / totalNotional >= 0.70) tPlus1Rollup = 'opened';
        else if (churnedNotional / totalNotional >= 0.70) tPlus1Rollup = 'churned';
        else tPlus1Rollup = 'mixed';
    }

    return {
        groupKey:              `chain:${symbol}:${windowStartMs}`,
        symbol,
        members,
        windowStartMs,
        windowDurationMs:      windowEndMs - windowStartMs,
        totalNotional,
        largestMemberNotional,
        strikeRange:           { min: Math.min(...strikes), max: Math.max(...strikes) },
        expiry:                expiries.length === 1 ? expiries[0] : 'multi-expiry',
        contractType:          types.length === 1 ? types[0] : 'mixed',
        isoCount:              members.filter(m => m.tags.includes('SWEEP')).length,
        hasSpread:             members.some(m => m.kind === 'structure'),
        tPlus1Rollup,
        tradingDate:           members[0].tradingDate,
    };
}

/**
 * Greedy chain-sweep grouper — runs on already-filtered rows.
 *
 * For each symbol, scans chronologically. When ≥ CHAIN_SWEEP_MIN_SIZE rows
 * share the same symbol and all fall within a rolling CHAIN_SWEEP_WINDOW_MS
 * of the earliest in the candidate set, they collapse into one ChainSweepGroup.
 * Each row belongs to at most one group. Greedy: earliest anchor wins.
 */
function applyChainSweepGrouping(rows: OrderRow[]): {
    items:       DisplayItem[];
    groupCount:  number;
    groupedRows: number;
} {
    const sorted   = [...rows].sort((a, b) => a.burstStartMs - b.burstStartMs);
    const consumed = new Set<string>();
    const groups: ChainSweepGroup[] = [];

    for (let i = 0; i < sorted.length; i++) {
        const anchor = sorted[i];
        if (consumed.has(anchor.orderKey)) continue;

        const windowEnd = anchor.burstStartMs + CHAIN_SWEEP_WINDOW_MS;
        const candidates = sorted.filter(r =>
            r.symbol === anchor.symbol &&
            !consumed.has(r.orderKey) &&
            r.burstStartMs >= anchor.burstStartMs &&
            r.burstStartMs <= windowEnd
        );

        if (candidates.length >= CHAIN_SWEEP_MIN_SIZE) {
            candidates.forEach(r => consumed.add(r.orderKey));
            groups.push(buildGroup(anchor.symbol, candidates));
        }
    }

    const ungrouped = rows.filter(r => !consumed.has(r.orderKey));
    return {
        items: [
            ...groups.map(g => ({ kind: 'group' as const, group: g })),
            ...ungrouped.map(r => ({ kind: 'order' as const, order: r })),
        ],
        groupCount:  groups.length,
        groupedRows: consumed.size,
    };
}

// ─── Constants ────────────────────────────────────────────────────────────────

const EXCHANGE_NAMES: Record<number, string> = {
    1: 'NYSE MKT', 2: 'NASDAQ', 3: 'NYSE Arca', 4: 'BATS',
    5: 'BOX', 6: 'CBOE', 7: 'ISE', 8: 'ISE GEM',
    9: 'MIAX', 10: 'C2', 11: 'PHLX', 12: 'AMEX',
    13: 'EDGX', 14: 'MIAX EMR', 15: 'MIAX PRL', 17: 'NasBX',
};

const CP_TOOLTIP =
    'C and P indicate contract type — call or put. Put volume is not put buying. ' +
    'Options volume includes hedgers, collars, covered writers, and outright buyers. ' +
    'Direction of initiation is not determinable from tape data alone.';

// ─── Spread label ─────────────────────────────────────────────────────────────
// Uses debit-spread convention: the stored `strike` is the long (debit) leg.
// Calls: long lower strike = bull call spread; long higher strike = bear call spread.
// Puts:  long higher strike = bear put spread; long lower strike = bull put spread.
function spreadStructureLabel(
    contractType: 'call' | 'put',
    longStrike: number,
    shortStrike: number,
): string {
    if (contractType === 'call') {
        return longStrike < shortStrike ? 'Bull call spread' : 'Bear call spread';
    }
    return longStrike > shortStrike ? 'Bear put spread' : 'Bull put spread';
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatEt(ms: number, includeDate = false): string {
    const opts: Intl.DateTimeFormatOptions = {
        timeZone: 'America/New_York',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    };
    if (includeDate) { opts.month = 'short'; opts.day = 'numeric'; }
    return new Intl.DateTimeFormat('en-US', opts).format(new Date(ms));
}

function formatPrintTime(ms: number): string {
    return new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(new Date(ms));
}

function fmt$(n: number, decimals = 1): string {
    if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(decimals)}M`;
    if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
    return `$${n.toFixed(0)}`;
}

function fmtStrike(s: number): string {
    return s % 1 === 0 ? `$${s}` : `$${s.toFixed(2)}`;
}

function fmtExpiry(iso: string): string {
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtNum(n: number): string {
    return new Intl.NumberFormat('en-US').format(n);
}

function fmtDuration(ms: number): string {
    const s = Math.round(ms / 1000);
    if (s < 60)  return `${s}s`;
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r > 0 ? `${m}m ${r}s` : `${m}m`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SegmentedControl<T extends string | number>({
    options, value, onChange,
}: { options: { label: string; value: T }[]; value: T; onChange: (v: T) => void }) {
    return (
        <div className="flex p-0.5 bg-input/40 border border-border/50 rounded-md">
            {options.map(opt => {
                const active = opt.value === value;
                return (
                    <button key={String(opt.value)} onClick={() => onChange(opt.value)}
                        className={`px-3 py-1 text-xs font-medium font-mono rounded-[4px] transition-all whitespace-nowrap ${
                            active
                                ? 'bg-card text-foreground shadow-sm border border-border'
                                : 'text-muted-foreground hover:text-foreground hover:bg-card/50 border border-transparent'
                        }`}>
                        {opt.label}
                    </button>
                );
            })}
        </div>
    );
}

function TPlus1Badge({ status, delta }: { status: 'awaiting' | 'opened' | 'churned'; delta: number | null }) {
    if (status === 'opened')  return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">OPENED ✓{delta != null && <span className="opacity-70">+{fmtNum(delta)}</span>}</span>;
    if (status === 'churned') return <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/25">CHURNED</span>;
    return <span className="text-[10px] font-mono text-muted-foreground/40">–</span>;
}

function TPlus1GroupBadge({ status }: { status: ChainSweepGroup['tPlus1Rollup'] }) {
    if (status === 'opened')  return <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">OPENED ✓</span>;
    if (status === 'churned') return <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/25">CHURNED</span>;
    if (status === 'mixed')   return <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-zinc-500/15 text-zinc-400 border border-zinc-500/25">MIXED</span>;
    return <span className="text-[10px] font-mono text-muted-foreground/40">–</span>;
}

function TagBadge({ tag }: { tag: string }) {
    const styles: Record<string, string> = {
        SWEEP:        'bg-sky-500/15 text-sky-400 border-sky-500/25',
        SPREAD:       'bg-violet-500/15 text-violet-400 border-violet-500/25',
        'NEW-STRIKE': 'bg-amber-500/15 text-amber-400 border-amber-500/25',
        'CHAIN SWEEP':'bg-orange-500/20 text-orange-300 border-orange-500/30',
    };
    const cls = styles[tag] ?? 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25';
    return (
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold tracking-wider border ${cls}`}>
            {tag}
        </span>
    );
}

function PrintsTable({ prints }: { prints: PrintDetail[] }) {
    if (prints.length === 0) {
        return <p className="text-xs font-mono text-muted-foreground italic py-2 px-3">Print detail not available for prior-day orders.</p>;
    }
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono">
                <thead>
                    <tr className="border-b border-border/40">
                        {['Time ET','Size','Price','Notional','Exchange','Type'].map(h => (
                            <th key={h} className={`px-3 py-1.5 text-muted-foreground font-normal uppercase tracking-wider text-[10px] ${h === 'Size' || h === 'Price' || h === 'Notional' ? 'text-right' : 'text-left'}`}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {prints.map((p, i) => (
                        <tr key={i} className={`border-b border-border/20 ${p.isCancelCorrection ? 'opacity-40' : ''}`}>
                            <td className="px-3 py-1 text-muted-foreground">{formatPrintTime(p.timeMs)}</td>
                            <td className="px-3 py-1 text-right">{fmtNum(p.size)}</td>
                            <td className="px-3 py-1 text-right">${p.price.toFixed(2)}</td>
                            <td className={`px-3 py-1 text-right font-medium ${p.notionalDollars >= 100_000 ? 'text-amber-400/90' : 'text-foreground'}`}>{fmt$(p.notionalDollars)}</td>
                            <td className="px-3 py-1 text-muted-foreground">{EXCHANGE_NAMES[p.exchangeId] ?? `X:${p.exchangeId}`}</td>
                            <td className="px-3 py-1">{p.isCancelCorrection ? <span className="text-rose-400/60">CANCEL</span> : <span className="text-muted-foreground">{p.conditionCategory}</span>}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Orders() {
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Filters
    const [period, setPeriod]               = useState<'today' | 'prior'>('today');
    const [ticker, setTicker]               = useState('');
    const [contractType, setContractType]   = useState<'all' | 'call' | 'put'>('all');
    const [minDollars, setMinDollars]       = useState(100_000);
    const [maxDte, setMaxDte]               = useState(0);
    const [tagFilters, setTagFilters]       = useState<Set<string>>(new Set());
    const [sortBy, setSortBy]               = useState<'time' | 'size'>('time');

    const { data, isLoading, isError, refetch } = useQuery<OrdersData>({
        queryKey: ['discount-options-orders'],
        queryFn: async () => {
            const res = await fetch('/api/discount-options/orders');
            if (!res.ok) throw new Error('Orders fetch failed');
            return res.json();
        },
        staleTime: 4 * 60 * 1000,
        refetchInterval: 5 * 60 * 1000,
    });

    const handleRefresh = async () => {
        setIsRefreshing(true);
        try { await refetch(); } finally { setIsRefreshing(false); }
    };

    const toggleExpand = (key: string) =>
        setExpanded(prev => { const next = new Set(prev); next.has(key) ? next.delete(key) : next.add(key); return next; });

    const toggleTag = (tag: string) =>
        setTagFilters(prev => { const next = new Set(prev); next.has(tag) ? next.delete(tag) : next.add(tag); return next; });

    const etDate = data?.etDate ?? '';

    // ── Build display items (filter → group → sort) ──────────────────────────
    const { items: displayItems, groupCount, groupedRows } = useMemo(() => {
        if (!data?.orders) return { items: [] as DisplayItem[], groupCount: 0, groupedRows: 0 };

        // Step 1: apply period + base row filters (before grouping)
        let rows = data.orders;
        rows = rows.filter(r => period === 'today' ? r.tradingDate === etDate : r.tradingDate !== etDate);
        if (ticker.trim()) { const q = ticker.trim().toUpperCase(); rows = rows.filter(r => r.symbol.includes(q)); }
        if (contractType !== 'all') rows = rows.filter(r => r.contractType === contractType);
        if (maxDte > 0)             rows = rows.filter(r => r.dte <= maxDte);
        // Tags filter on individual rows — groups inherit from members
        if (tagFilters.size > 0)    rows = rows.filter(r => [...tagFilters].every(t => r.tags.includes(t)));

        // Step 2: chain-sweep grouping on filtered rows
        const { items: ungroupedItems, groupCount, groupedRows } = applyChainSweepGrouping(rows);

        // Step 3: apply min-$ (groups use totalNotional; individual orders use orderDollars)
        const filtered = ungroupedItems.filter(item =>
            item.kind === 'group'
                ? item.group.totalNotional >= minDollars
                : item.order.orderDollars  >= minDollars
        );

        // Step 4: sort — interleaved by time or total notional
        if (sortBy === 'size') {
            filtered.sort((a, b) => {
                const aVal = a.kind === 'group' ? a.group.totalNotional  : a.order.orderDollars;
                const bVal = b.kind === 'group' ? b.group.totalNotional  : b.order.orderDollars;
                return bVal - aVal;
            });
        } else {
            filtered.sort((a, b) => {
                const aMs = a.kind === 'group' ? a.group.windowStartMs : a.order.burstStartMs;
                const bMs = b.kind === 'group' ? b.group.windowStartMs : b.order.burstStartMs;
                return bMs - aMs; // newest first
            });
        }

        return { items: filtered, groupCount, groupedRows };
    }, [data, period, ticker, contractType, minDollars, maxDte, tagFilters, sortBy, etDate]);

    // Display row count (groups count as 1)
    const displayCount = displayItems.length;

    // ── Summary stats ────────────────────────────────────────────────────────
    const todaySummary = useMemo(() => {
        const todayRows = data?.orders.filter(r => r.tradingDate === etDate) ?? [];
        return {
            rawCount:    todayRows.length,
            totalDollars: todayRows.reduce((s, r) => s + r.orderDollars, 0),
            sweepCount:   todayRows.filter(r => r.tags.includes('SWEEP')).length,
            spreadCount:  todayRows.filter(r => r.kind === 'structure').length,
        };
    }, [data, etDate]);

    const scannedAt = data?.scannedAt ? new Date(data.scannedAt) : null;
    const timeStr   = scannedAt
        ? scannedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
        : '--:--:--';

    // ── Subtitle for header ───────────────────────────────────────────────────
    const headerSubtitle = !isLoading && groupCount > 0
        ? `${todaySummary.rawCount} orders · ${groupedRows} in ${groupCount} chain sweep${groupCount !== 1 ? 's' : ''}`
        : 'One row per reconstructed order · 15-min delay · no directional interpretation';

    // ── Helper: render one order row (used for both top-level and group-nested) ─
    const renderOrderRow = (row: OrderRow, indent = false) => {
        const isCall     = row.contractType === 'call';
        const isExpanded = expanded.has(row.orderKey);
        const isSpread   = row.kind === 'structure';
        const isPriorDay = row.tradingDate !== etDate;
        const borderL    = indent
            ? 'border-l-[2px] border-l-border/30'
            : isCall ? 'border-l-[3px] border-l-emerald-500/40' : 'border-l-[3px] border-l-rose-500/40';
        const bgCls = indent ? 'bg-card/5' : '';

        return (
            <React.Fragment key={row.orderKey}>
                <TableRow
                    className={`group border-b border-border/60 cursor-pointer hover:bg-card/50 transition-colors ${borderL} ${bgCls}`}
                    onClick={() => toggleExpand(row.orderKey)}
                >
                    <TableCell className="px-2 py-3 w-8">
                        <span className="text-muted-foreground/40 group-hover:text-muted-foreground transition-colors">
                            {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </span>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                        <span className="font-mono text-sm text-muted-foreground">
                            {isPriorDay ? formatEt(row.burstStartMs, true) : formatEt(row.burstStartMs)}
                        </span>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center justify-center min-w-[3.5rem] px-2 py-0.5 rounded border border-purple-500/30 bg-purple-500/10 text-purple-400 font-bold font-mono text-sm">
                                {row.symbol}
                            </span>
                            <span className={`inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[9px] font-bold tracking-widest uppercase ${
                                isCall
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/20'
                            }`}>{isCall ? 'C' : 'P'}</span>
                        </div>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                        <div className="flex flex-col">
                            {isSpread && row.partnerStrike != null ? (
                                <span className="font-mono text-[13px] font-semibold tracking-tight">
                                    {fmtStrike(Math.min(row.strike, row.partnerStrike))}/
                                    {Math.max(row.strike, row.partnerStrike) % 1 === 0
                                        ? Math.max(row.strike, row.partnerStrike)
                                        : Math.max(row.strike, row.partnerStrike).toFixed(2)}
                                    <span className="text-muted-foreground font-normal text-[10px] ml-1">
                                        {spreadStructureLabel(row.contractType as 'call' | 'put', row.strike, row.partnerStrike)}
                                    </span>
                                </span>
                            ) : (
                                <span className="font-mono text-[13px] font-semibold tracking-tight">{fmtStrike(row.strike)}</span>
                            )}
                            <span className="font-mono text-[11px] text-muted-foreground mt-0.5">{fmtExpiry(row.expiry)}</span>
                        </div>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                        <span className={`font-mono text-sm ${row.dte <= 7 ? 'text-amber-400' : 'text-muted-foreground'}`}>{row.dte}d</span>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right font-mono text-sm tracking-tight">{fmtNum(row.orderSize)}</TableCell>
                    <TableCell className="px-4 py-3 text-right">
                        {isSpread && row.grossDollars != null ? (
                            <div className="flex flex-col items-end">
                                <span className="font-mono text-[13px] font-semibold text-amber-400/90">
                                    {fmt$(row.orderDollars)} <span className="text-[10px] font-normal text-muted-foreground">net</span>
                                </span>
                                <span className="font-mono text-[10px] text-muted-foreground">{fmt$(row.grossDollars)} gross</span>
                            </div>
                        ) : (
                            <span className="font-mono text-[13px] font-semibold text-amber-400/90">{fmt$(row.orderDollars)}</span>
                        )}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                        <span className="font-mono text-[11px] text-muted-foreground">{row.printCount}p · {row.distinctExchanges}e</span>
                    </TableCell>
                    <TableCell className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">{row.tags.map(t => <TagBadge key={t} tag={t} />)}</div>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                        <div className="flex flex-col items-end gap-0.5">
                            <span className="font-mono text-[10px] text-muted-foreground/60">OI {fmtNum(row.priorOI)}</span>
                            <span className="font-mono text-[10px] text-muted-foreground/40">vol {fmtNum(row.dayVolume)}</span>
                        </div>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                        <TPlus1Badge status={row.tPlus1Status} delta={row.tPlus1OiDelta} />
                    </TableCell>
                </TableRow>

                {isExpanded && (
                    <TableRow className="border-b border-border/60 bg-card/10">
                        <TableCell colSpan={11} className="px-0 py-0">
                            <div className="border-l-4 border-primary/20 ml-8 my-2 mr-4 rounded-md bg-card/30 border border-border/40 overflow-hidden">
                                <div className="flex items-center justify-between px-3 py-2 border-b border-border/30">
                                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                                        {row.contractTicker} · {isSpread && row.partnerStrike != null
                                            ? spreadStructureLabel(row.contractType as 'call' | 'put', row.strike, row.partnerStrike) + ' · debit leg prints'
                                            : 'burst prints'}
                                    </span>
                                    {isPriorDay && <span className="text-[10px] font-mono text-muted-foreground/50 italic">Prior-day · print detail not stored</span>}
                                </div>
                                <PrintsTable prints={row.prints} />
                            </div>
                        </TableCell>
                    </TableRow>
                )}
            </React.Fragment>
        );
    };

    // ── Render chain-sweep group row ──────────────────────────────────────────
    const renderGroupRow = (group: ChainSweepGroup) => {
        const isExpanded = expanded.has(group.groupKey);
        const isPriorDay = group.tradingDate !== etDate;
        const ctLabel    = group.contractType === 'mixed' ? 'mixed' : group.contractType === 'call' ? 'C' : 'P';
        const strikeLabel = group.strikeRange.min === group.strikeRange.max
            ? fmtStrike(group.strikeRange.min)
            : `${fmtStrike(group.strikeRange.min)}–${fmtStrike(group.strikeRange.max).replace('$', '')}`;
        const expiryLabel = group.expiry === 'multi-expiry' ? 'multi-exp' : fmtExpiry(group.expiry);

        return (
            <React.Fragment key={group.groupKey}>
                {/* Group header row — amber-gold left border, subtle warm bg */}
                <TableRow
                    className="group border-b border-border/60 cursor-pointer hover:bg-amber-500/5 transition-colors border-l-[3px] border-l-orange-400/60 bg-amber-500/[0.03]"
                    onClick={() => toggleExpand(group.groupKey)}
                >
                    {/* Expand toggle */}
                    <TableCell className="px-2 py-3 w-8">
                        <span className="text-orange-400/60 group-hover:text-orange-400 transition-colors">
                            {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </span>
                    </TableCell>

                    {/* Time: window start + duration */}
                    <TableCell className="px-4 py-3">
                        <div className="flex flex-col">
                            <span className="font-mono text-sm text-foreground">
                                {isPriorDay ? formatEt(group.windowStartMs, true) : formatEt(group.windowStartMs)}
                            </span>
                            <span className="font-mono text-[10px] text-orange-400/80">
                                · {fmtDuration(group.windowDurationMs)}
                            </span>
                        </div>
                    </TableCell>

                    {/* Symbol + member count */}
                    <TableCell className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center justify-center min-w-[3.5rem] px-2 py-0.5 rounded border border-orange-500/40 bg-orange-500/10 text-orange-300 font-bold font-mono text-sm">
                                {group.symbol}
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] text-[9px] font-bold tracking-widest uppercase bg-orange-500/20 text-orange-300 border border-orange-500/30">
                                <Layers className="w-2.5 h-2.5" />
                                {group.members.length}
                            </span>
                            {group.contractType !== 'mixed' && (
                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[9px] font-bold tracking-widest uppercase ${
                                    group.contractType === 'call'
                                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                        : 'bg-rose-500/15 text-rose-400 border border-rose-500/20'
                                }`}>{ctLabel}</span>
                            )}
                        </div>
                    </TableCell>

                    {/* Contract: strike range + C/P + expiry */}
                    <TableCell className="px-4 py-3">
                        <div className="flex flex-col">
                            <span className="font-mono text-[13px] font-semibold tracking-tight">
                                {strikeLabel}
                                {group.contractType === 'mixed' && (
                                    <span className="text-muted-foreground font-normal text-[10px] ml-1">mixed</span>
                                )}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground mt-0.5">{expiryLabel}</span>
                        </div>
                    </TableCell>

                    {/* DTE: n/a for multi-contract groups */}
                    <TableCell className="px-3 py-3 text-right">
                        <span className="font-mono text-[11px] text-muted-foreground/40">—</span>
                    </TableCell>

                    {/* Size: omit (sum of heterogeneous contracts is misleading) */}
                    <TableCell className="px-3 py-3 text-right">
                        <span className="font-mono text-[11px] text-muted-foreground/40">—</span>
                    </TableCell>

                    {/* Order $: total notional */}
                    <TableCell className="px-4 py-3 text-right">
                        <div className="flex flex-col items-end">
                            <span className="font-mono text-[14px] font-bold text-orange-300">
                                {fmt$(group.totalNotional)}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                                largest {fmt$(group.largestMemberNotional, 0)}
                            </span>
                        </div>
                    </TableCell>

                    {/* Texture: member count + ISO count */}
                    <TableCell className="px-3 py-3 text-right">
                        <div className="flex flex-col items-end gap-0.5">
                            <span className="font-mono text-[11px] text-muted-foreground">{group.members.length} orders</span>
                            {group.isoCount > 0 && (
                                <span className="font-mono text-[10px] text-sky-400/80">ISO:{group.isoCount}</span>
                            )}
                        </div>
                    </TableCell>

                    {/* Tags */}
                    <TableCell className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                            <TagBadge tag="CHAIN SWEEP" />
                            {group.hasSpread && <TagBadge tag="SPREAD" />}
                        </div>
                    </TableCell>

                    {/* Context: blank (multi-contract, no single OI) */}
                    <TableCell className="px-3 py-3" />

                    {/* T+1 rollup */}
                    <TableCell className="px-3 py-3 text-right">
                        <TPlus1GroupBadge status={group.tPlus1Rollup} />
                    </TableCell>
                </TableRow>

                {/* Expanded: member order rows */}
                {isExpanded && (
                    <TableRow className="border-b border-border/60 bg-card/5">
                        <TableCell colSpan={11} className="px-0 py-0">
                            <div className="ml-6 my-1 mr-2 border-l-2 border-orange-400/25 pl-2">
                                <div className="px-3 py-1.5 border-b border-border/30">
                                    <span className="text-[10px] font-mono uppercase tracking-wider text-orange-400/70">
                                        {group.members.length} orders · {fmtDuration(group.windowDurationMs)} window · {fmt$(group.totalNotional)} total
                                    </span>
                                </div>
                                <Table className="w-full">
                                    <TableBody>
                                        {group.members
                                            .slice()
                                            .sort((a, b) => a.burstStartMs - b.burstStartMs)
                                            .map(member => renderOrderRow(member, true))}
                                    </TableBody>
                                </Table>
                            </div>
                        </TableCell>
                    </TableRow>
                )}
            </React.Fragment>
        );
    };

    return (
        <div className="min-h-[100dvh] bg-background text-foreground flex flex-col font-sans">
            {/* Tab nav */}
            <div className="border-b border-border bg-card/30 sticky top-0 z-20">
                <div className="max-w-[1800px] mx-auto px-4 md:px-6 lg:px-8 flex items-center h-12">
                    <Link href="/" className="px-5 h-full flex items-center text-sm font-mono text-muted-foreground hover:text-foreground transition-colors">
                        Signals
                    </Link>
                    <Link href="/orders" className="px-5 h-full flex items-center text-sm font-mono font-bold border-b-2 border-primary text-foreground">
                        Orders
                    </Link>
                </div>
            </div>

            <div className="flex-1 w-full p-4 md:p-6 lg:p-8 max-w-[1800px] mx-auto">

                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-6">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-3">
                            Institutional Order Flow
                            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-mono tracking-wider font-semibold">LIVE</span>
                        </h1>
                        <p className="text-sm text-muted-foreground font-mono mt-1.5">
                            {headerSubtitle}
                        </p>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="flex flex-col items-end">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Last Scan</span>
                            <div className="flex items-center gap-1.5 text-sm font-mono text-foreground">
                                <Clock className="w-3.5 h-3.5 text-primary" />
                                {timeStr}
                            </div>
                        </div>
                        <div className="w-px h-8 bg-border" />
                        <Button onClick={handleRefresh} disabled={isRefreshing || isLoading} variant="outline"
                            className="bg-card border-border hover:bg-card/80 hover:text-foreground h-10 px-4">
                            <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin text-primary' : 'text-muted-foreground'}`} />
                            {isRefreshing ? 'Loading...' : 'Refresh'}
                        </Button>
                    </div>
                </div>

                {/* Summary stats */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                    {[
                        { label: "Today's Orders", value: isLoading ? '—' : String(todaySummary.rawCount) },
                        { label: 'Total Notional', value: isLoading ? '—' : fmt$(todaySummary.totalDollars) },
                        { label: 'ISO Sweeps',     value: isLoading ? '—' : String(todaySummary.sweepCount) },
                        { label: 'Spread Structures', value: isLoading ? '—' : String(todaySummary.spreadCount) },
                    ].map(({ label, value }) => (
                        <div key={label} className="bg-card/40 border border-border rounded-lg px-5 py-3 flex flex-col shadow-sm">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">{label}</span>
                            <span className="text-xl font-bold font-mono tracking-tight">{value}</span>
                        </div>
                    ))}
                </div>

                {/* Filter bar */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 bg-card/30 border border-border rounded-lg mb-5">
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Period</span>
                        <SegmentedControl<'today' | 'prior'>
                            options={[{ label: 'Today', value: 'today' }, { label: 'Prior Day', value: 'prior' }]}
                            value={period} onChange={setPeriod} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Ticker</span>
                        <input type="text" placeholder="e.g. AAPL" value={ticker}
                            onChange={e => setTicker(e.target.value.toUpperCase())}
                            className="h-7 w-24 px-2 py-1 text-xs font-mono bg-input/40 border border-border/50 rounded-[4px] text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Type</span>
                        <SegmentedControl<'all' | 'call' | 'put'>
                            options={[{ label: 'All', value: 'all' }, { label: 'C', value: 'call' }, { label: 'P', value: 'put' }]}
                            value={contractType} onChange={setContractType} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Min Order $</span>
                        <SegmentedControl<number>
                            options={[{ label: '$100K', value: 100_000 }, { label: '$250K', value: 250_000 }, { label: '$1M', value: 1_000_000 }]}
                            value={minDollars} onChange={setMinDollars} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">DTE</span>
                        <SegmentedControl<number>
                            options={[{ label: 'All', value: 0 }, { label: '≤7d', value: 7 }, { label: '≤30d', value: 30 }]}
                            value={maxDte} onChange={setMaxDte} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Tags</span>
                        <div className="flex gap-1.5">
                            {['SWEEP', 'SPREAD', 'NEW-STRIKE'].map(tag => {
                                const active = tagFilters.has(tag);
                                const colors: Record<string, string> = {
                                    SWEEP:        active ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'    : 'text-muted-foreground border-border/50 hover:text-sky-400',
                                    SPREAD:       active ? 'bg-violet-500/20 text-violet-300 border-violet-500/40' : 'text-muted-foreground border-border/50 hover:text-violet-400',
                                    'NEW-STRIKE': active ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'text-muted-foreground border-border/50 hover:text-amber-400',
                                };
                                return (
                                    <button key={tag} onClick={() => toggleTag(tag)}
                                        className={`px-2.5 py-1 text-[10px] font-mono font-bold rounded-[4px] border transition-all ${colors[tag]}`}>
                                        {tag}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div className="flex flex-col gap-1.5 ml-auto">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Sort</span>
                        <SegmentedControl<'time' | 'size'>
                            options={[{ label: 'Time ↓', value: 'time' }, { label: 'Size ↓', value: 'size' }]}
                            value={sortBy} onChange={setSortBy} />
                    </div>
                </div>

                {/* Table */}
                <div className="rounded-lg border border-border bg-card/20 overflow-hidden shadow-sm">
                    <Table className="w-full">
                        <TableHeader className="bg-card border-b border-border/80 sticky top-0 z-10">
                            <TableRow className="border-0 hover:bg-transparent">
                                <TableHead className="h-11 w-8 px-2" />
                                <TableHead className="h-11 px-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[100px]">Time ET</TableHead>
                                <TableHead className="h-11 px-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                                    <div className="flex items-center gap-1.5">
                                        <span>Ticker</span>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <span className="text-muted-foreground/50 hover:text-muted-foreground cursor-help"><Info className="w-3 h-3" /></span>
                                            </TooltipTrigger>
                                            <TooltipContent side="bottom" className="max-w-[280px] text-xs">{CP_TOOLTIP}</TooltipContent>
                                        </Tooltip>
                                    </div>
                                </TableHead>
                                <TableHead className="h-11 px-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Contract</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[55px]">DTE</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[70px]">Size</TableHead>
                                <TableHead className="h-11 px-4 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Order $</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[90px]">Texture</TableHead>
                                <TableHead className="h-11 px-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Tags</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Context</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[100px]">T+1</TableHead>
                            </TableRow>
                        </TableHeader>

                        <TableBody>
                            {isLoading ? (
                                Array.from({ length: 12 }).map((_, i) => (
                                    <TableRow key={i} className="border-border/50">
                                        <TableCell className="px-2 py-3" />
                                        {Array.from({ length: 10 }).map((__, j) => (
                                            <TableCell key={j} className="px-4 py-3"><Skeleton className="h-5 w-full bg-muted/40" /></TableCell>
                                        ))}
                                    </TableRow>
                                ))
                            ) : isError ? (
                                <TableRow className="border-0 hover:bg-transparent">
                                    <TableCell colSpan={11} className="h-[400px] text-center">
                                        <div className="flex flex-col items-center justify-center text-rose-500">
                                            <AlertCircle className="w-10 h-10 mb-3 opacity-80" />
                                            <p className="text-base font-medium">Failed to load orders</p>
                                            <p className="text-sm text-rose-500/70 mt-1 mb-4">Check API connectivity.</p>
                                            <Button variant="outline" className="border-rose-500/30 text-rose-400 hover:bg-rose-500/10" onClick={() => refetch()}>
                                                <RefreshCw className="w-4 h-4 mr-2" /> Try Again
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : displayItems.length === 0 ? (
                                <TableRow className="border-0 hover:bg-transparent">
                                    <TableCell colSpan={11} className="h-[360px] text-center">
                                        <div className="flex flex-col items-center justify-center text-muted-foreground">
                                            <Activity className="w-10 h-10 mb-3 opacity-20" />
                                            <p className="text-base font-medium text-foreground">No orders match your filters</p>
                                            <p className="text-sm mt-1 max-w-xs">
                                                {period === 'prior'
                                                    ? 'No prior-day orders stored yet. Orders accumulate after each scan.'
                                                    : 'Adjust filters or wait for the next scan cycle.'}
                                            </p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                displayItems.map(item =>
                                    item.kind === 'group'
                                        ? renderGroupRow(item.group)
                                        : renderOrderRow(item.order)
                                )
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* Footer */}
                {displayItems.length > 0 && (
                    <p className="mt-3 text-[11px] font-mono text-muted-foreground/50 text-right">
                        {displayCount} row{displayCount !== 1 ? 's' : ''}{groupCount > 0 ? ` (${groupCount} chain sweep${groupCount !== 1 ? 's' : ''} · ${groupedRows} orders collapsed)` : ''} · data ~15 min delayed
                    </p>
                )}
            </div>
        </div>
    );
}
