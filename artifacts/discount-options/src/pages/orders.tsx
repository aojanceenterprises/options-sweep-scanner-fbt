import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { RefreshCw, ChevronRight, ChevronDown, Info, Clock, Activity, AlertCircle } from 'lucide-react';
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

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatEt(ms: number, includeDate = false): string {
    const opts: Intl.DateTimeFormatOptions = {
        timeZone: 'America/New_York',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    };
    if (includeDate) {
        opts.month = 'short';
        opts.day = 'numeric';
    }
    return new Intl.DateTimeFormat('en-US', opts).format(new Date(ms));
}

function formatPrintTime(ms: number): string {
    const opts: Intl.DateTimeFormatOptions = {
        timeZone: 'America/New_York',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    };
    return new Intl.DateTimeFormat('en-US', opts).format(new Date(ms));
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
    // "2026-08-21" → "Aug 21"
    const d = new Date(iso + 'T12:00:00Z');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtNum(n: number): string {
    return new Intl.NumberFormat('en-US').format(n);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SegmentedControl<T extends string | number>({
    options, value, onChange,
}: {
    options: { label: string; value: T }[];
    value: T;
    onChange: (v: T) => void;
}) {
    return (
        <div className="flex p-0.5 bg-input/40 border border-border/50 rounded-md">
            {options.map(opt => {
                const active = opt.value === value;
                return (
                    <button
                        key={String(opt.value)}
                        onClick={() => onChange(opt.value)}
                        className={`px-3 py-1 text-xs font-medium font-mono rounded-[4px] transition-all whitespace-nowrap ${
                            active
                                ? 'bg-card text-foreground shadow-sm border border-border'
                                : 'text-muted-foreground hover:text-foreground hover:bg-card/50 border border-transparent'
                        }`}
                    >
                        {opt.label}
                    </button>
                );
            })}
        </div>
    );
}

function TPlus1Badge({ status, delta }: { status: 'awaiting' | 'opened' | 'churned'; delta: number | null }) {
    if (status === 'opened') {
        return (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                OPENED ✓
                {delta != null && <span className="opacity-70">+{fmtNum(delta)}</span>}
            </span>
        );
    }
    if (status === 'churned') {
        return (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/25">
                CHURNED
            </span>
        );
    }
    return <span className="text-[10px] font-mono text-muted-foreground/40">–</span>;
}

function TagBadge({ tag }: { tag: string }) {
    const styles: Record<string, string> = {
        SWEEP:      'bg-sky-500/15 text-sky-400 border-sky-500/25',
        SPREAD:     'bg-violet-500/15 text-violet-400 border-violet-500/25',
        'NEW-STRIKE': 'bg-amber-500/15 text-amber-400 border-amber-500/25',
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
        return (
            <p className="text-xs font-mono text-muted-foreground italic py-2 px-3">
                Print detail not available for prior-day orders.
            </p>
        );
    }
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono">
                <thead>
                    <tr className="border-b border-border/40">
                        <th className="text-left px-3 py-1.5 text-muted-foreground font-normal uppercase tracking-wider text-[10px]">Time ET</th>
                        <th className="text-right px-3 py-1.5 text-muted-foreground font-normal uppercase tracking-wider text-[10px]">Size</th>
                        <th className="text-right px-3 py-1.5 text-muted-foreground font-normal uppercase tracking-wider text-[10px]">Price</th>
                        <th className="text-right px-3 py-1.5 text-muted-foreground font-normal uppercase tracking-wider text-[10px]">Notional</th>
                        <th className="text-left px-3 py-1.5 text-muted-foreground font-normal uppercase tracking-wider text-[10px]">Exchange</th>
                        <th className="text-left px-3 py-1.5 text-muted-foreground font-normal uppercase tracking-wider text-[10px]">Type</th>
                    </tr>
                </thead>
                <tbody>
                    {prints.map((p, i) => (
                        <tr key={i} className={`border-b border-border/20 ${p.isCancelCorrection ? 'opacity-40' : ''}`}>
                            <td className="px-3 py-1 text-muted-foreground">{formatPrintTime(p.timeMs)}</td>
                            <td className="px-3 py-1 text-right">{fmtNum(p.size)}</td>
                            <td className="px-3 py-1 text-right">${p.price.toFixed(2)}</td>
                            <td className={`px-3 py-1 text-right font-medium ${p.notionalDollars >= 100_000 ? 'text-amber-400/90' : 'text-foreground'}`}>
                                {fmt$(p.notionalDollars)}
                            </td>
                            <td className="px-3 py-1 text-muted-foreground">
                                {EXCHANGE_NAMES[p.exchangeId] ?? `X:${p.exchangeId}`}
                            </td>
                            <td className="px-3 py-1">
                                {p.isCancelCorrection ? (
                                    <span className="text-rose-400/60">CANCEL</span>
                                ) : (
                                    <span className="text-muted-foreground">{p.conditionCategory}</span>
                                )}
                            </td>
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
    const [period, setPeriod] = useState<'today' | 'prior'>('today');
    const [ticker, setTicker] = useState('');
    const [contractType, setContractType] = useState<'all' | 'call' | 'put'>('all');
    const [minDollars, setMinDollars] = useState(100_000);
    const [maxDte, setMaxDte] = useState(0); // 0 = all
    const [tagFilters, setTagFilters] = useState<Set<string>>(new Set());
    const [sortBy, setSortBy] = useState<'time' | 'size'>('time');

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

    const toggleExpand = (key: string) => {
        setExpanded(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    };

    const toggleTag = (tag: string) => {
        setTagFilters(prev => {
            const next = new Set(prev);
            if (next.has(tag)) next.delete(tag); else next.add(tag);
            return next;
        });
    };

    const etDate = data?.etDate ?? '';

    const filtered = useMemo(() => {
        if (!data?.orders) return [];
        let rows = data.orders;

        // Period
        rows = rows.filter(r => period === 'today' ? r.tradingDate === etDate : r.tradingDate !== etDate);

        // Ticker search
        if (ticker.trim()) {
            const q = ticker.trim().toUpperCase();
            rows = rows.filter(r => r.symbol.includes(q));
        }

        // C / P
        if (contractType !== 'all') rows = rows.filter(r => r.contractType === contractType);

        // Min order dollars
        rows = rows.filter(r => r.orderDollars >= minDollars);

        // DTE
        if (maxDte > 0) rows = rows.filter(r => r.dte <= maxDte);

        // Tags (AND logic — must have ALL selected tags)
        if (tagFilters.size > 0) {
            rows = rows.filter(r => [...tagFilters].every(t => r.tags.includes(t)));
        }

        // Sort
        if (sortBy === 'size') {
            rows = [...rows].sort((a, b) => b.orderDollars - a.orderDollars);
        }
        // else: already newest-first from server

        return rows;
    }, [data, period, ticker, contractType, minDollars, maxDte, tagFilters, sortBy, etDate]);

    // Summary stats for today's rows
    const todaySummary = useMemo(() => {
        const todayRows = data?.orders.filter(r => r.tradingDate === etDate) ?? [];
        return {
            count:     todayRows.length,
            totalDollars: todayRows.reduce((s, r) => s + r.orderDollars, 0),
            sweepCount:   todayRows.filter(r => r.tags.includes('SWEEP')).length,
            spreadCount:  todayRows.filter(r => r.kind === 'structure').length,
        };
    }, [data, etDate]);

    const scannedAt = data?.scannedAt ? new Date(data.scannedAt) : null;
    const timeStr = scannedAt
        ? scannedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
        : '--:--:--';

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
                            One row per reconstructed order · 15-min delay · no directional interpretation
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
                        <Button
                            onClick={handleRefresh}
                            disabled={isRefreshing || isLoading}
                            variant="outline"
                            className="bg-card border-border hover:bg-card/80 hover:text-foreground h-10 px-4"
                        >
                            <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin text-primary' : 'text-muted-foreground'}`} />
                            {isRefreshing ? 'Loading...' : 'Refresh'}
                        </Button>
                    </div>
                </div>

                {/* Summary stats */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                    {[
                        { label: "Today's Orders", value: isLoading ? '—' : String(todaySummary.count) },
                        { label: 'Total Notional', value: isLoading ? '—' : fmt$(todaySummary.totalDollars) },
                        { label: 'ISO Sweeps', value: isLoading ? '—' : String(todaySummary.sweepCount) },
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
                    {/* Period */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Period</span>
                        <SegmentedControl<'today' | 'prior'>
                            options={[{ label: 'Today', value: 'today' }, { label: 'Prior Day', value: 'prior' }]}
                            value={period} onChange={setPeriod}
                        />
                    </div>

                    {/* Ticker search */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Ticker</span>
                        <input
                            type="text"
                            placeholder="e.g. AAPL"
                            value={ticker}
                            onChange={e => setTicker(e.target.value.toUpperCase())}
                            className="h-7 w-24 px-2 py-1 text-xs font-mono bg-input/40 border border-border/50 rounded-[4px] text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50"
                        />
                    </div>

                    {/* C / P */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Type</span>
                        <SegmentedControl<'all' | 'call' | 'put'>
                            options={[{ label: 'All', value: 'all' }, { label: 'C', value: 'call' }, { label: 'P', value: 'put' }]}
                            value={contractType} onChange={setContractType}
                        />
                    </div>

                    {/* Min order $ */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Min Order $</span>
                        <SegmentedControl<number>
                            options={[{ label: '$100K', value: 100_000 }, { label: '$250K', value: 250_000 }, { label: '$1M', value: 1_000_000 }]}
                            value={minDollars} onChange={setMinDollars}
                        />
                    </div>

                    {/* DTE */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">DTE</span>
                        <SegmentedControl<number>
                            options={[{ label: 'All', value: 0 }, { label: '≤7d', value: 7 }, { label: '≤30d', value: 30 }]}
                            value={maxDte} onChange={setMaxDte}
                        />
                    </div>

                    {/* Tag filters */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Tags</span>
                        <div className="flex gap-1.5">
                            {['SWEEP', 'SPREAD', 'NEW-STRIKE'].map(tag => {
                                const active = tagFilters.has(tag);
                                const colors: Record<string, string> = {
                                    SWEEP:       active ? 'bg-sky-500/20 text-sky-300 border-sky-500/40' : 'text-muted-foreground border-border/50 hover:text-sky-400',
                                    SPREAD:      active ? 'bg-violet-500/20 text-violet-300 border-violet-500/40' : 'text-muted-foreground border-border/50 hover:text-violet-400',
                                    'NEW-STRIKE': active ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'text-muted-foreground border-border/50 hover:text-amber-400',
                                };
                                return (
                                    <button
                                        key={tag}
                                        onClick={() => toggleTag(tag)}
                                        className={`px-2.5 py-1 text-[10px] font-mono font-bold rounded-[4px] border transition-all ${colors[tag]}`}
                                    >
                                        {tag}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Sort */}
                    <div className="flex flex-col gap-1.5 ml-auto">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Sort</span>
                        <SegmentedControl<'time' | 'size'>
                            options={[{ label: 'Time ↓', value: 'time' }, { label: 'Size ↓', value: 'size' }]}
                            value={sortBy} onChange={setSortBy}
                        />
                    </div>
                </div>

                {/* Table */}
                <div className="rounded-lg border border-border bg-card/20 overflow-hidden shadow-sm">
                    <Table className="w-full">
                        <TableHeader className="bg-card border-b border-border/80 sticky top-0 z-10">
                            <TableRow className="border-0 hover:bg-transparent">
                                <TableHead className="h-11 w-8 px-2" />
                                <TableHead className="h-11 px-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[90px]">Time ET</TableHead>
                                <TableHead className="h-11 px-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                                    <div className="flex items-center gap-1.5">
                                        <span>Ticker</span>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <span className="text-muted-foreground/50 hover:text-muted-foreground cursor-help">
                                                    <Info className="w-3 h-3" />
                                                </span>
                                            </TooltipTrigger>
                                            <TooltipContent side="bottom" className="max-w-[280px] text-xs">
                                                {CP_TOOLTIP}
                                            </TooltipContent>
                                        </Tooltip>
                                    </div>
                                </TableHead>
                                <TableHead className="h-11 px-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Contract</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[55px]">DTE</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[70px]">Size</TableHead>
                                <TableHead className="h-11 px-4 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Order $</TableHead>
                                <TableHead className="h-11 px-3 text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[80px]">Texture</TableHead>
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
                                            <TableCell key={j} className="px-4 py-3">
                                                <Skeleton className="h-5 w-full bg-muted/40" />
                                            </TableCell>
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
                            ) : filtered.length === 0 ? (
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
                                filtered.map(row => {
                                    const isCall    = row.contractType === 'call';
                                    const isExpanded = expanded.has(row.orderKey);
                                    const isSpread  = row.kind === 'structure';
                                    const isPriorDay = row.tradingDate !== etDate;
                                    const borderL   = isCall ? 'border-l-[3px] border-l-emerald-500/40' : 'border-l-[3px] border-l-rose-500/40';

                                    return (
                                        <React.Fragment key={row.orderKey}>
                                            <TableRow
                                                className={`group border-b border-border/60 cursor-pointer hover:bg-card/50 transition-colors ${borderL}`}
                                                onClick={() => toggleExpand(row.orderKey)}
                                            >
                                                {/* Expand toggle */}
                                                <TableCell className="px-2 py-3 w-8">
                                                    <span className="text-muted-foreground/40 group-hover:text-muted-foreground transition-colors">
                                                        {isExpanded
                                                            ? <ChevronDown className="w-3.5 h-3.5" />
                                                            : <ChevronRight className="w-3.5 h-3.5" />}
                                                    </span>
                                                </TableCell>

                                                {/* Time */}
                                                <TableCell className="px-4 py-3">
                                                    <span className="font-mono text-sm text-muted-foreground">
                                                        {isPriorDay
                                                            ? formatEt(row.burstStartMs, true)
                                                            : formatEt(row.burstStartMs)}
                                                    </span>
                                                </TableCell>

                                                {/* Ticker + C/P */}
                                                <TableCell className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="inline-flex items-center justify-center min-w-[3.5rem] px-2 py-0.5 rounded border border-purple-500/30 bg-purple-500/10 text-purple-400 font-bold font-mono text-sm">
                                                            {row.symbol}
                                                        </span>
                                                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[9px] font-bold tracking-widest uppercase ${
                                                            isCall
                                                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                                                : 'bg-rose-500/15 text-rose-400 border border-rose-500/20'
                                                        }`}>
                                                            {isCall ? 'C' : 'P'}
                                                        </span>
                                                    </div>
                                                </TableCell>

                                                {/* Contract */}
                                                <TableCell className="px-4 py-3">
                                                    <div className="flex flex-col">
                                                        {isSpread && row.partnerStrike != null ? (
                                                            <span className="font-mono text-[13px] font-semibold tracking-tight">
                                                                {fmtStrike(Math.min(row.strike, row.partnerStrike))}/
                                                                {/* second leg: no $ prefix, just the number */}
                                                                {Math.max(row.strike, row.partnerStrike) % 1 === 0
                                                                    ? Math.max(row.strike, row.partnerStrike)
                                                                    : Math.max(row.strike, row.partnerStrike).toFixed(2)}
                                                                <span className="text-muted-foreground font-normal text-[10px] ml-1">
                                                                    {row.contractType} vertical
                                                                </span>
                                                            </span>
                                                        ) : (
                                                            <span className="font-mono text-[13px] font-semibold tracking-tight">
                                                                {fmtStrike(row.strike)}
                                                            </span>
                                                        )}
                                                        <span className="font-mono text-[11px] text-muted-foreground mt-0.5">
                                                            {fmtExpiry(row.expiry)}
                                                        </span>
                                                    </div>
                                                </TableCell>

                                                {/* DTE */}
                                                <TableCell className="px-3 py-3 text-right">
                                                    <span className={`font-mono text-sm ${row.dte <= 7 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                                                        {row.dte}d
                                                    </span>
                                                </TableCell>

                                                {/* Size */}
                                                <TableCell className="px-3 py-3 text-right font-mono text-sm tracking-tight">
                                                    {fmtNum(row.orderSize)}
                                                </TableCell>

                                                {/* Order $ */}
                                                <TableCell className="px-4 py-3 text-right">
                                                    {isSpread && row.grossDollars != null ? (
                                                        <div className="flex flex-col items-end">
                                                            <span className="font-mono text-[13px] font-semibold text-amber-400/90">
                                                                {fmt$(row.orderDollars)} <span className="text-[10px] font-normal text-muted-foreground">net</span>
                                                            </span>
                                                            <span className="font-mono text-[10px] text-muted-foreground">
                                                                {fmt$(row.grossDollars)} gross
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="font-mono text-[13px] font-semibold text-amber-400/90">
                                                            {fmt$(row.orderDollars)}
                                                        </span>
                                                    )}
                                                </TableCell>

                                                {/* Texture */}
                                                <TableCell className="px-3 py-3 text-right">
                                                    <span className="font-mono text-[11px] text-muted-foreground">
                                                        {row.printCount}p · {row.distinctExchanges}e
                                                    </span>
                                                </TableCell>

                                                {/* Tags */}
                                                <TableCell className="px-3 py-3">
                                                    <div className="flex flex-wrap gap-1">
                                                        {row.tags.map(t => <TagBadge key={t} tag={t} />)}
                                                    </div>
                                                </TableCell>

                                                {/* Context */}
                                                <TableCell className="px-3 py-3 text-right">
                                                    <div className="flex flex-col items-end gap-0.5">
                                                        <span className="font-mono text-[10px] text-muted-foreground/60">
                                                            OI {fmtNum(row.priorOI)}
                                                        </span>
                                                        <span className="font-mono text-[10px] text-muted-foreground/40">
                                                            vol {fmtNum(row.dayVolume)}
                                                        </span>
                                                    </div>
                                                </TableCell>

                                                {/* T+1 */}
                                                <TableCell className="px-3 py-3 text-right">
                                                    <TPlus1Badge status={row.tPlus1Status} delta={row.tPlus1OiDelta} />
                                                </TableCell>
                                            </TableRow>

                                            {/* Expanded print detail */}
                                            {isExpanded && (
                                                <TableRow className="border-b border-border/60 bg-card/10">
                                                    <TableCell colSpan={11} className="px-0 py-0">
                                                        <div className="border-l-4 border-primary/20 ml-8 my-2 mr-4 rounded-md bg-card/30 border border-border/40 overflow-hidden">
                                                            <div className="flex items-center justify-between px-3 py-2 border-b border-border/30">
                                                                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                                                                    {row.contractTicker} · {isSpread ? 'dominant burst (long leg)' : 'burst prints'}
                                                                </span>
                                                                {isPriorDay && (
                                                                    <span className="text-[10px] font-mono text-muted-foreground/50 italic">
                                                                        Prior-day · print detail not stored
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <PrintsTable prints={row.prints} />
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </React.Fragment>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* Footer */}
                {filtered.length > 0 && (
                    <p className="mt-3 text-[11px] font-mono text-muted-foreground/50 text-right">
                        Showing {filtered.length} order{filtered.length !== 1 ? 's' : ''} · data ~15 min delayed
                    </p>
                )}
            </div>
        </div>
    );
}
