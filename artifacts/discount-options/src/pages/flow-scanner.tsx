import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { 
  useGetOptionsFlow, 
  getOptionsFlow,
  getGetOptionsFlowQueryKey,
  GetOptionsFlowContractType,
  GetOptionsFlowSortBy
} from '@workspace/api-client-react';
import { RefreshCw, Activity, AlertCircle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { motion, AnimatePresence } from 'framer-motion';

// --- Helpers ---
function formatCurrencyShort(value: number | null | undefined) {
    if (value == null) return '--';
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
    return `$${value.toFixed(0)}`;
}

function formatNumber(value: number | null | undefined) {
    if (value == null) return '--';
    return new Intl.NumberFormat('en-US').format(value);
}

function formatDate(dateStr: string) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatOtmPct(pct: number | null | undefined) {
    if (pct == null) return <span className="text-muted-foreground">—</span>;
    
    const isItm = pct < -0.5;
    const isOtm = pct > 0.5;
    
    let colorClass = "text-muted-foreground";
    let label = "ATM";
    let sign = "";
    
    if (isItm) {
        colorClass = "text-rose-400";
        label = "ITM";
        sign = "-";
    } else if (isOtm) {
        colorClass = "text-emerald-400";
        label = "OTM";
        sign = "+";
    }
    
    const val = Math.abs(pct).toFixed(1);
    
    return (
        <span className={`font-mono text-sm ${colorClass}`}>
            {sign}{val}% <span className="text-[10px] opacity-70 ml-0.5">{label}</span>
        </span>
    );
}

// --- Components ---
interface SegmentedControlProps<T extends string | number> {
    options: { label: string; value: T }[];
    value: T;
    // Accept both plain callbacks and React state setters
    onChange: (val: T) => unknown;
}

function SegmentedControl<T extends string | number>({ options, value, onChange }: SegmentedControlProps<T>) {
    return (
        <div className="flex p-0.5 bg-input/40 border border-border/50 rounded-md">
            {options.map(opt => {
                const isActive = value === opt.value;
                return (
                    <button
                        key={String(opt.value)}
                        onClick={() => onChange(opt.value)}
                        className={`px-3 py-1 text-xs font-medium font-mono rounded-[4px] transition-all whitespace-nowrap ${
                            isActive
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

function StatCard({ label, value, valueClass = "text-foreground" }: { label: string, value: string | number, valueClass?: string }) {
    return (
        <div className="bg-card/40 border border-border rounded-lg p-5 flex flex-col justify-center shadow-sm relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 hover:opacity-100 transition-opacity"></div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 z-10">{label}</span>
            <span className={`text-2xl font-bold font-mono tracking-tight z-10 ${valueClass}`}>{value}</span>
        </div>
    );
}

function SpikeBadge({ ratio, oi }: { ratio: number; oi: number }) {
    // OI=0 means a brand-new position — no prior open interest to compare against.
    // Show a distinct "NEW" badge rather than the meaningless "999×" number.
    if (oi === 0) {
        return (
            <div className="inline-flex items-center px-2 py-0.5 rounded-sm border font-mono text-xs bg-violet-500/15 text-violet-400 border-violet-500/25 font-semibold tracking-wider">
                NEW
            </div>
        );
    }

    let colorClass = "bg-zinc-500/10 text-zinc-300 border-zinc-500/20";
    if (ratio >= 10) {
        colorClass = "bg-red-500/20 text-red-400 border-red-500/30 shadow-[0_0_8px_rgba(239,68,68,0.3)] font-bold";
    } else if (ratio >= 5) {
        colorClass = "bg-orange-500/20 text-orange-400 border-orange-500/30 font-bold";
    } else if (ratio >= 2) {
        colorClass = "bg-amber-500/20 text-amber-400 border-amber-500/30 font-bold";
    }
    
    return (
        <div className={`inline-flex items-center px-2 py-0.5 rounded-sm border font-mono text-xs ${colorClass}`}>
            {ratio.toFixed(1)}×
        </div>
    );
}

export default function FlowScanner() {
    const queryClient = useQueryClient();
    const [isRefreshing, setIsRefreshing] = useState(false);
    
    // Filters
    const [minSpike, setMinSpike] = useState<number>(1.5);
    const [contractType, setContractType] = useState<GetOptionsFlowContractType>('all');
    const [sortBy, setSortBy] = useState<GetOptionsFlowSortBy>('spike');
    const [minPremium, setMinPremium] = useState<number>(10000);
    const [maxDte, setMaxDte] = useState<number>(90);
    // minOI=10 default filters out the OI=0/1 noise where a single overnight
    // position makes any volume look like a 999× spike. Use 0 to see all.
    const [minOI, setMinOI] = useState<number>(10);
    // maxItmPct=35 excludes deeply-ITM contracts whose "premium" is mostly
    // intrinsic stock value, not directional option premium.
    const [maxItmPct, setMaxItmPct] = useState<number>(35);

    const params = {
        minSpike,
        contractType,
        sortBy,
        minPremium,
        maxDte,
        minOI,
        maxItmPct,
        limit: 200
    };

    const { data, isLoading, isError, refetch } = useGetOptionsFlow(params, {
        query: {
            enabled: true,
            queryKey: getGetOptionsFlowQueryKey(params)
        }
    });

    const flows = data?.flows || [];
    const summary = data?.summary;

    const handleRefresh = async () => {
        setIsRefreshing(true);
        try {
            const freshData = await getOptionsFlow({ ...params, refresh: true });
            queryClient.setQueryData(getGetOptionsFlowQueryKey(params), freshData);
        } catch (err) {
            console.error("Refresh failed", err);
        } finally {
            setIsRefreshing(false);
        }
    };

    const scannedAtDate = data?.scannedAt ? new Date(data.scannedAt) : null;
    const timeString = scannedAtDate 
        ? scannedAtDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) 
        : '--:--:--';

    const callPutRatio = summary?.callPutRatio;
    const cpColor = callPutRatio && callPutRatio > 1.2 ? 'text-emerald-400' : callPutRatio && callPutRatio < 0.8 ? 'text-rose-400' : 'text-foreground';

    const [, navigate] = useLocation();

    return (
        <div className="min-h-[100dvh] bg-background text-foreground flex flex-col font-sans">
            {/* Tab nav */}
            <div className="border-b border-border bg-card/20">
                <div className="max-w-[1800px] mx-auto px-4 md:px-6 lg:px-8 flex items-center gap-1 h-12">
                    <button
                        onClick={() => navigate('/')}
                        className="px-4 h-full text-sm font-mono font-semibold border-b-2 border-primary text-foreground transition-colors"
                    >
                        Scanner
                    </button>
                    <button
                        onClick={() => navigate('/signals')}
                        className="px-4 h-full text-sm font-mono font-medium border-b-2 border-transparent text-muted-foreground hover:text-foreground transition-colors"
                    >
                        Signals
                    </button>
                </div>
            </div>

            <div className="flex-1 w-full p-4 md:p-6 lg:p-8 max-w-[1800px] mx-auto">
                
                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 mb-8">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-3">
                            Options Flow Scanner
                            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-mono tracking-wider font-semibold">LIVE</span>
                        </h1>
                        <p className="text-sm text-muted-foreground font-mono mt-2">Unusual volume vs open interest</p>
                    </div>
                    
                    <div className="flex items-center gap-4">
                        <div className="flex flex-col items-end">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Last Scan</span>
                            <div className="flex items-center gap-1.5 text-sm font-mono text-foreground">
                                <Clock className="w-3.5 h-3.5 text-primary" />
                                {timeString}
                            </div>
                        </div>
                        <div className="w-px h-8 bg-border"></div>
                        <Button 
                            onClick={handleRefresh} 
                            disabled={isRefreshing || isLoading} 
                            variant="outline" 
                            className="bg-card border-border hover:bg-card/80 hover:text-foreground h-10 px-4"
                        >
                            <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin text-primary' : 'text-muted-foreground'}`} />
                            {isRefreshing ? 'Scanning...' : 'Refresh'}
                        </Button>
                    </div>
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                    <StatCard label="Total Flows" value={summary?.totalFlows != null ? formatNumber(summary.totalFlows) : '--'} />
                    <StatCard label="Avg Spike Ratio" value={summary?.avgSpikeRatio != null ? `${summary.avgSpikeRatio.toFixed(1)}×` : '--'} valueClass="text-amber-400" />
                    <StatCard label="C/P Ratio" value={summary?.callPutRatio != null ? summary.callPutRatio.toFixed(2) : '--'} valueClass={cpColor} />
                    <StatCard label="Total Premium" value={summary?.totalPremium != null ? formatCurrencyShort(summary.totalPremium) : '--'} />
                </div>

                {/* Filters */}
                <div className="flex flex-wrap items-center gap-x-8 gap-y-4 p-5 bg-card/30 border border-border rounded-lg mb-6">
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest font-semibold">Min Spike</span>
                        <SegmentedControl<number> options={[
                            {label: '1.5×', value: 1.5},
                            {label: '2.0×', value: 2},
                            {label: '3.0×', value: 3},
                            {label: '5.0×', value: 5},
                            {label: '10×', value: 10}
                        ]} value={minSpike} onChange={(v) => setMinSpike(v)} />
                    </div>
                    
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest font-semibold">Contract Type</span>
                        <SegmentedControl<GetOptionsFlowContractType> options={[
                            {label: 'All', value: 'all'},
                            {label: 'Calls', value: 'call'},
                            {label: 'Puts', value: 'put'}
                        ]} value={contractType} onChange={(v) => setContractType(v)} />
                    </div>
                    
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest font-semibold">Min Premium</span>
                        <SegmentedControl<number> options={[
                            {label: '$10K', value: 10000},
                            {label: '$50K', value: 50000},
                            {label: '$100K', value: 100000},
                            {label: '$500K', value: 500000}
                        ]} value={minPremium} onChange={(v) => setMinPremium(v)} />
                    </div>
                    
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest font-semibold">Max DTE</span>
                        <SegmentedControl<number> options={[
                            {label: '30d', value: 30},
                            {label: '60d', value: 60},
                            {label: '90d', value: 90}
                        ]} value={maxDte} onChange={(v) => setMaxDte(v)} />
                    </div>
                    
                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest font-semibold">Min OI</span>
                        <SegmentedControl<number> options={[
                            {label: '0', value: 0},
                            {label: '10', value: 10},
                            {label: '50', value: 50},
                            {label: '100', value: 100}
                        ]} value={minOI} onChange={(v) => setMinOI(v)} />
                    </div>

                    <div className="flex flex-col gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest font-semibold">Sort By</span>
                        <SegmentedControl<GetOptionsFlowSortBy> options={[
                            {label: 'Spike', value: 'spike'},
                            {label: 'Premium', value: 'premium'},
                            {label: 'DTE', value: 'dte'},
                            {label: 'Volume', value: 'volume'}
                        ]} value={sortBy} onChange={(v) => setSortBy(v)} />
                    </div>
                </div>

                {/* Main Table */}
                <div className="rounded-lg border border-border bg-card/20 overflow-hidden shadow-sm">
                    <Table className="w-full">
                        <TableHeader className="bg-card border-b border-border/80 sticky top-0 z-10">
                            <TableRow className="border-0 hover:bg-transparent">
                                <TableHead className="h-11 px-4 align-middle font-mono text-[10px] uppercase tracking-widest text-muted-foreground w-[130px]">Ticker</TableHead>
                                <TableHead className="h-11 px-4 align-middle font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Contract</TableHead>
                                <TableHead className="h-11 px-4 align-middle text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">OTM %</TableHead>
                                <TableHead className="h-11 px-4 align-middle text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Day Vol</TableHead>
                                <TableHead className="h-11 px-4 align-middle text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">OI</TableHead>
                                <TableHead className="h-11 px-4 align-middle text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Spike</TableHead>
                                <TableHead className="h-11 px-4 align-middle text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Premium</TableHead>
                                <TableHead className="h-11 px-4 align-middle text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">IV</TableHead>
                                <TableHead className="h-11 px-4 align-middle text-right font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Last</TableHead>
                            </TableRow>
                        </TableHeader>
                        
                        <TableBody>
                            {isLoading ? (
                                Array.from({ length: 15 }).map((_, i) => (
                                    <TableRow key={i} className="border-border/50 bg-card/10">
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-16 bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-8 w-20 bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-16 ml-auto bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-16 ml-auto bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-16 ml-auto bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-12 ml-auto bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-20 ml-auto bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-12 ml-auto bg-muted/50" /></TableCell>
                                        <TableCell className="px-4 py-3"><Skeleton className="h-6 w-12 ml-auto bg-muted/50" /></TableCell>
                                    </TableRow>
                                ))
                            ) : isError ? (
                                <TableRow className="border-0 hover:bg-transparent">
                                    <TableCell colSpan={9} className="h-[400px] text-center">
                                        <div className="flex flex-col items-center justify-center text-rose-500">
                                            <AlertCircle className="w-12 h-12 mb-4 opacity-80" />
                                            <p className="text-lg font-medium tracking-tight">Failed to load scanner data</p>
                                            <p className="text-sm text-rose-500/70 mt-1 mb-6 max-w-md">There was a problem communicating with the data provider.</p>
                                            <Button variant="outline" className="border-rose-500/30 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300" onClick={() => refetch()}>
                                                <RefreshCw className="w-4 h-4 mr-2" />
                                                Try Again
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : flows.length === 0 ? (
                                <TableRow className="border-0 hover:bg-transparent">
                                    <TableCell colSpan={9} className="h-[400px] text-center">
                                        <div className="flex flex-col items-center justify-center text-muted-foreground">
                                            <Activity className="w-12 h-12 mb-4 opacity-20" />
                                            <p className="text-lg font-medium text-foreground tracking-tight">No unusual flow found</p>
                                            <p className="text-sm mt-1 max-w-sm text-muted-foreground">Adjust your filters to see more results. Try lowering the spike threshold or minimum premium.</p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                <AnimatePresence mode="popLayout">
                                    {flows.map((flow, i) => {
                                        const isCall = flow.contractType === 'call';
                                        const borderClass = isCall ? 'border-l-[3px] border-l-emerald-500/40' : 'border-l-[3px] border-l-rose-500/40';
                                        
                                        return (
                                            <motion.tr
                                                layout
                                                initial={{ opacity: 0, y: 5 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, scale: 0.98 }}
                                                transition={{ duration: 0.2, delay: Math.min(i * 0.02, 0.5) }}
                                                key={flow.contractTicker}
                                                className={`group border-b border-border/60 bg-transparent hover:bg-card/60 transition-colors ${borderClass}`}
                                            >
                                                <TableCell className="px-4 py-3">
                                                    <div className="flex items-center gap-2">
                                                        <span className="inline-flex items-center justify-center min-w-[3.5rem] px-2 py-0.5 rounded border border-purple-500/30 bg-purple-500/10 text-purple-400 font-bold font-mono text-sm shadow-sm">
                                                            {flow.symbol}
                                                        </span>
                                                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded-[3px] text-[9px] font-bold tracking-widest uppercase shadow-sm ${
                                                            isCall ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/15 text-rose-400 border border-rose-500/20'
                                                        }`}>
                                                            {isCall ? 'CALL' : 'PUT'}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-4 py-3">
                                                    <div className="flex flex-col">
                                                        <span className="font-mono text-[13px] font-semibold tracking-tight">${flow.strike}</span>
                                                        <span className="font-mono text-[11px] text-muted-foreground mt-0.5">
                                                            {formatDate(flow.expiry)} <span className="opacity-40 mx-0.5">·</span> <span className={flow.dte < 7 ? 'text-amber-400/80' : ''}>{flow.dte}d</span>
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right">
                                                    {formatOtmPct(flow.otmPct)}
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right font-mono text-sm tracking-tight">
                                                    {formatNumber(flow.dayVolume)}
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right font-mono text-sm tracking-tight text-muted-foreground">
                                                    {formatNumber(flow.openInterest)}
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right">
                                                    <SpikeBadge ratio={flow.spikeRatio} oi={flow.openInterest} />
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right font-mono text-[13px] font-medium text-amber-400/90 tracking-tight">
                                                    {formatCurrencyShort(flow.approxPremium)}
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right font-mono text-sm text-muted-foreground tracking-tight">
                                                    {flow.iv ? `${(flow.iv * 100).toFixed(1)}%` : '—'}
                                                </TableCell>
                                                <TableCell className="px-4 py-3 text-right font-mono text-sm font-medium tracking-tight">
                                                    ${flow.lastPrice.toFixed(2)}
                                                </TableCell>
                                            </motion.tr>
                                        );
                                    })}
                                </AnimatePresence>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>
        </div>
    );
}
