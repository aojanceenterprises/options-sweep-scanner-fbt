import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { RefreshCw, CheckCircle2, Clock, AlertTriangle, ShieldCheck, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Types ────────────────────────────────────────────────────────────────────

interface StatusBucket {
    count:   number;
    dollars: number;
}

interface CohortStats {
    label:          string;
    total:          number;
    totalDollars:   number;
    opened:         StatusBucket;
    churned:        StatusBucket;
    awaiting:       StatusBucket;
    openRate:       number | null;  // null = no resolved orders yet
    dollarOpenRate: number | null;
}

interface Comparison {
    label:       string;
    description: string;
    cohortA:     CohortStats;
    cohortB:     CohortStats;
}

interface SuspectEvent {
    symbol:      string;
    count:       number;
    outcome:     string;
    tier:        string;
    lastSeenAt:  string;
}

interface ReconciliationReport {
    generatedAt:  string;
    priorDate:    string | null;
    currentDate:  string;
    status:       'pending' | 'complete';
    pendingNote:  string | null;
    overall: {
        total:        number;
        totalDollars: number;
        opened:       StatusBucket;
        churned:      StatusBucket;
        awaiting:     StatusBucket;
        openRate:       number | null;
        dollarOpenRate: number | null;
    };
    comparisons:    Comparison[];
    suspectEvents: {
        total:            number;
        affectedSymbols:  number;
        sessionWindow:    number;
        bySymbol:         SuspectEvent[];
    };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt$(n: number, dec = 1): string {
    if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(dec)}M`;
    if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
    return `$${n.toFixed(0)}`;
}

function pct(n: number | null): string {
    if (n === null) return '—';
    return `${(n * 100).toFixed(1)}%`;
}

function fmtDate(iso: string | null): string {
    if (!iso) return '—';
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function fmtTs(iso: string): string {
    return new Date(iso).toLocaleTimeString('en-US', {
        timeZone: 'America/New_York',
        hour: '2-digit', minute: '2-digit', hour12: false,
    }) + ' ET';
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Single bar showing opened / churned / awaiting distribution */
function StatusBar({ opened, churned, awaiting, total }: { opened: number; churned: number; awaiting: number; total: number }) {
    if (total === 0) return <div className="h-2 rounded-full bg-zinc-800 w-full" />;
    const opPct = (opened  / total) * 100;
    const chPct = (churned / total) * 100;
    const awPct = (awaiting / total) * 100;
    return (
        <div className="flex h-2 rounded-full overflow-hidden w-full">
            {opPct > 0 && <div style={{ width: `${opPct}%` }} className="bg-emerald-500" />}
            {chPct > 0 && <div style={{ width: `${chPct}%` }} className="bg-rose-500/70" />}
            {awPct > 0 && <div style={{ width: `${awPct}%` }} className="bg-zinc-700" />}
        </div>
    );
}

/** Open-rate cell: count-based and dollar-weighted stacked */
function OpenRateCell({ countRate, dollarRate }: { countRate: number | null; dollarRate: number | null }) {
    const pending = countRate === null;
    return (
        <div className="flex flex-col items-end gap-0.5">
            <span className={`font-mono text-sm font-semibold ${pending ? 'text-muted-foreground/40' : countRate! >= 0.6 ? 'text-emerald-400' : countRate! >= 0.4 ? 'text-amber-400' : 'text-rose-400'}`}>
                {pct(countRate)}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground/60">
                {pct(dollarRate)} <span className="opacity-60">$-wtd</span>
            </span>
        </div>
    );
}

/** One comparison card */
function ComparisonCard({ comp }: { comp: Comparison }) {
    const cohorts = [comp.cohortA, comp.cohortB];
    return (
        <div className="rounded-lg border border-border/50 bg-card/40 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/40 bg-card/20">
                <p className="text-xs font-mono font-semibold text-foreground tracking-wide">{comp.label}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">{comp.description}</p>
            </div>
            <div className="divide-y divide-border/30">
                {cohorts.map(c => (
                    <div key={c.label} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3 mb-2">
                            <div>
                                <span className="text-xs font-mono font-medium text-foreground">{c.label}</span>
                                <span className="ml-2 text-[10px] font-mono text-muted-foreground/60">{c.total} orders · {fmt$(c.totalDollars)}</span>
                            </div>
                            <OpenRateCell countRate={c.openRate} dollarRate={c.dollarOpenRate} />
                        </div>
                        <StatusBar opened={c.opened.count} churned={c.churned.count} awaiting={c.awaiting.count} total={c.total} />
                        <div className="flex gap-3 mt-1.5 text-[10px] font-mono text-muted-foreground">
                            <span><span className="text-emerald-400">■</span> {c.opened.count} opened ({fmt$(c.opened.dollars)})</span>
                            <span><span className="text-rose-400/70">■</span> {c.churned.count} churned</span>
                            <span><span className="text-zinc-600">■</span> {c.awaiting.count} awaiting</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function Reconciliation() {
    const { data, isLoading, isError, refetch, isFetching } = useQuery<ReconciliationReport>({
        queryKey: ['discount-options-reconciliation'],
        queryFn: async () => {
            const res = await fetch('/api/discount-options/reconciliation');
            if (!res.ok) throw new Error('Fetch failed');
            return res.json();
        },
        staleTime: 60_000,
        refetchInterval: 90_000,
    });

    const isPending = data?.status === 'pending';

    return (
        <div className="min-h-[100dvh] bg-background text-foreground flex flex-col font-sans">

            {/* Tab nav */}
            <div className="border-b border-border bg-card/30 sticky top-0 z-20">
                <div className="max-w-[1400px] mx-auto px-4 md:px-6 lg:px-8 flex items-center h-12">
                    <Link href="/" className="px-5 h-full flex items-center text-sm font-mono text-muted-foreground hover:text-foreground transition-colors">Signals</Link>
                    <Link href="/orders" className="px-5 h-full flex items-center text-sm font-mono text-muted-foreground hover:text-foreground transition-colors">Orders</Link>
                    <Link href="/reconciliation" className="px-5 h-full flex items-center text-sm font-mono font-bold border-b-2 border-primary text-foreground">T+1 Report</Link>
                </div>
            </div>

            <div className="flex-1 w-full p-4 md:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-6">

                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">T+1 Reconciliation</h1>
                        <p className="text-sm text-muted-foreground font-mono mt-1">
                            {data ? (
                                <>Aug 13 orders · reconciled against {fmtDate(data.currentDate)} OI</>
                            ) : (
                                'OI delta confirmation — opened vs churned'
                            )}
                        </p>
                    </div>
                    <Button
                        variant="outline" size="sm"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="gap-2 font-mono text-xs"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>
                </div>

                {isLoading && (
                    <div className="flex items-center justify-center py-20">
                        <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground" />
                    </div>
                )}

                {isError && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span className="text-sm font-mono text-rose-300">Failed to load reconciliation report.</span>
                    </div>
                )}

                {data && (
                    <>
                        {/* Status banner */}
                        {isPending ? (
                            <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-5 py-4 flex items-start gap-3">
                                <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-sm font-mono font-semibold text-amber-300">Pending — market not yet open</p>
                                    <p className="text-xs font-mono text-amber-400/70 mt-0.5">{data.pendingNote}</p>
                                </div>
                            </div>
                        ) : (
                            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-5 py-4 flex items-center gap-3">
                                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                                <p className="text-sm font-mono font-semibold text-emerald-300">
                                    Reconciliation complete · {fmtDate(data.priorDate)} orders resolved
                                </p>
                            </div>
                        )}

                        {/* Overall summary */}
                        <div className="rounded-lg border border-border/50 bg-card/40 overflow-hidden">
                            <div className="px-4 py-3 border-b border-border/40 bg-card/20">
                                <p className="text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wider">Overall · {data.overall.total} orders · {fmt$(data.overall.totalDollars)}</p>
                            </div>
                            <div className="p-4 space-y-3">
                                <StatusBar
                                    opened={data.overall.opened.count}
                                    churned={data.overall.churned.count}
                                    awaiting={data.overall.awaiting.count}
                                    total={data.overall.total}
                                />
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    {[
                                        { label: 'Opened', count: data.overall.opened.count, dollars: data.overall.opened.dollars, cls: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20' },
                                        { label: 'Churned', count: data.overall.churned.count, dollars: data.overall.churned.dollars, cls: 'text-rose-400', bg: 'bg-rose-500/10 border-rose-500/20' },
                                        { label: 'Awaiting', count: data.overall.awaiting.count, dollars: data.overall.awaiting.dollars, cls: 'text-muted-foreground', bg: 'bg-zinc-800/40 border-zinc-700/30' },
                                        {
                                            label: 'Open rate',
                                            count: null,
                                            dollars: null,
                                            cls: data.overall.openRate === null ? 'text-muted-foreground/40' : data.overall.openRate >= 0.6 ? 'text-emerald-400' : 'text-amber-400',
                                            bg: 'bg-card/20 border-border/30',
                                            rate: data.overall.openRate,
                                            dollarRate: data.overall.dollarOpenRate,
                                        },
                                    ].map(item => (
                                        <div key={item.label} className={`rounded-md border px-3 py-2.5 ${item.bg}`}>
                                            <p className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-1">{item.label}</p>
                                            {'rate' in item ? (
                                                <>
                                                    <p className={`text-xl font-mono font-bold ${item.cls}`}>{pct(item.rate ?? null)}</p>
                                                    <p className="text-[10px] font-mono text-muted-foreground/50">{pct(item.dollarRate ?? null)} $-wtd</p>
                                                </>
                                            ) : (
                                                <>
                                                    <p className={`text-xl font-mono font-bold ${item.cls}`}>{item.count}</p>
                                                    <p className="text-[10px] font-mono text-muted-foreground/50">{item.dollars != null ? fmt$(item.dollars) : '—'}</p>
                                                </>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Pre-registered comparisons */}
                        <div>
                            <h2 className="text-xs font-mono font-semibold uppercase tracking-wider text-muted-foreground mb-3">Pre-registered comparisons</h2>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {data.comparisons.map(comp => (
                                    <ComparisonCard key={comp.label} comp={comp} />
                                ))}
                            </div>
                        </div>

                        {/* Suspect price events */}
                        <div className="rounded-lg border border-border/50 bg-card/40 overflow-hidden">
                            <div className="px-4 py-3 border-b border-border/40 bg-card/20 flex items-center gap-2">
                                <ShieldCheck className="w-4 h-4 text-muted-foreground" />
                                <p className="text-xs font-mono font-semibold text-muted-foreground uppercase tracking-wider">
                                    Price integrity · {data.suspectEvents.sessionWindow}-session check
                                </p>
                            </div>
                            <div className="p-4">
                                {data.suspectEvents.total === 0 ? (
                                    <div className="flex items-center gap-2 text-sm font-mono">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                        <span className="text-emerald-300 font-medium">Clean</span>
                                        <span className="text-muted-foreground/60">— 0 suspect price events in {data.suspectEvents.sessionWindow} sessions</span>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-sm font-mono mb-3">
                                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                                            <span className="text-amber-300 font-medium">{data.suspectEvents.total} events</span>
                                            <span className="text-muted-foreground/60">across {data.suspectEvents.affectedSymbols} ticker{data.suspectEvents.affectedSymbols !== 1 ? 's' : ''}</span>
                                        </div>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-[11px] font-mono">
                                                <thead>
                                                    <tr className="border-b border-border/40 text-muted-foreground/60">
                                                        {['Symbol','Events','Outcome','Tier','Last seen'].map(h => (
                                                            <th key={h} className="px-3 py-1.5 text-left font-normal uppercase tracking-wider text-[10px]">{h}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {data.suspectEvents.bySymbol.map((ev, i) => (
                                                        <tr key={i} className="border-b border-border/20">
                                                            <td className="px-3 py-1.5 font-semibold text-foreground">{ev.symbol}</td>
                                                            <td className="px-3 py-1.5">{ev.count}</td>
                                                            <td className="px-3 py-1.5">
                                                                <span className={ev.outcome === 'excluded' ? 'text-rose-400' : 'text-amber-400'}>{ev.outcome}</span>
                                                            </td>
                                                            <td className="px-3 py-1.5 text-muted-foreground">{ev.tier}</td>
                                                            <td className="px-3 py-1.5 text-muted-foreground">{fmtTs(ev.lastSeenAt)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Footer */}
                        <p className="text-[10px] font-mono text-muted-foreground/40 text-right">
                            Generated {fmtTs(data.generatedAt)} · refreshes every 90s
                        </p>
                    </>
                )}
            </div>
        </div>
    );
}
