import * as React from "react";
import { useParams, Link } from "wouter";
import { useGetOpportunityHistory, getGetOpportunityHistoryQueryKey } from "@workspace/api-client-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, ReferenceDot, ReferenceLine } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Loader2, Info, TrendingDown, Clock, BarChart4, Zap, Target, CheckCircle2, Circle } from "lucide-react";
import { format, parseISO } from "date-fns";

export default function OpportunityDetail() {
  const { id } = useParams<{ id: string }>();

  const { data: history, isLoading } = useGetOpportunityHistory(id, {
    query: {
      queryKey: getGetOpportunityHistoryQueryKey(id),
      enabled: !!id
    }
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="font-mono text-sm tracking-widest animate-pulse">LOADING HISTORY...</p>
        </div>
      </div>
    );
  }

  if (!history) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
        <h2 className="text-2xl font-mono text-foreground mb-4">OPPORTUNITY_NOT_FOUND</h2>
        <Button asChild variant="outline">
          <Link href="/opportunities">
            <ArrowLeft className="w-4 h-4 mr-2" />
            BACK TO LIST
          </Link>
        </Button>
      </div>
    );
  }

  const getTierVariant = (tier: string) => {
    switch (tier) {
      case 'weekend': return 'weekend';
      case 'black-friday': return 'blackFriday';
      case 'black-friday-plus': return 'blackFridayPlus';
      default: return 'outline';
    }
  };

  const getTierLabel = (tier: string) => {
    switch (tier) {
      case 'weekend': return 'WEEKEND DEAL (40%+)';
      case 'black-friday': return 'BLACK FRIDAY (60%+)';
      case 'black-friday-plus': return 'BLACK FRIDAY PLUS (75%+)';
      default: return tier.toUpperCase();
    }
  };

  // Format chart data
  const chartData = history.bars.map((bar: any) => ({
    ...bar,
    parsedDate: parseISO(bar.date),
    displayDate: format(parseISO(bar.date), 'MMM d'),
  }));

  // Peak: red dot — the high water mark
  const peakDataPoint = chartData.find((b) => b.date === history.peakDate || b.date.startsWith(history.peakDate.split('T')[0]));

  // Milestone hit detection: scan bars starting from triggerDate (or peakDate)
  // for the first bar where close >= targetPrice.
  const scanStart = (history as any).triggerDate ?? history.peakDate;
  function findHitDate(targetPrice: number): string | null {
    let scanning = false;
    for (const b of chartData) {
      if (b.date >= scanStart) scanning = true;
      if (scanning && b.close >= targetPrice) return b.date;
    }
    return null;
  }

  const gap = history.peakPrice - history.currentPrice;
  const milestones = [
    { label: "Conservative", recoveryPct: 0.25, color: "text-foreground",  colorHex: "#a3a3a3" },
    { label: "Moderate",     recoveryPct: 0.50, color: "text-amber-400",   colorHex: "#fbbf24" },
    { label: "Aggressive",   recoveryPct: 0.75, color: "text-primary",     colorHex: "hsl(var(--primary))" },
    { label: "Full Recovery",recoveryPct: 1.00, color: "text-destructive", colorHex: "hsl(var(--destructive))" },
  ].map(m => {
    const targetPrice = history.currentPrice + m.recoveryPct * gap;
    const gainPct     = ((targetPrice - history.currentPrice) / history.currentPrice) * 100;
    const multiple    = targetPrice / history.currentPrice;
    const hitDate     = findHitDate(targetPrice);
    return { ...m, targetPrice, gainPct, multiple, hitDate };
  });

  // Trigger: green dot — first time the option crossed the tier discount threshold.
  // Use stored triggerDate from DB if available; otherwise compute from bars.
  let triggerDataPoint: typeof chartData[number] | undefined = undefined;
  if ((history as any).triggerDate) {
    triggerDataPoint = chartData.find((b) => b.date === (history as any).triggerDate);
  }
  if (!triggerDataPoint) {
    // Fallback: compute from bars
    const tierMultiplier = history.tier === 'black-friday-plus' ? 0.25 : history.tier === 'black-friday' ? 0.40 : 0.60;
    const triggerLevel = history.peakPrice * tierMultiplier;
    let pastPeak = false;
    for (const b of chartData) {
      if (b.date >= history.peakDate) pastPeak = true;
      if (pastPeak && b.close <= triggerLevel) {
        triggerDataPoint = b;
        break;
      }
    }
  }

  // Custom tooltip for chart
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-popover border border-border p-3 shadow-lg">
          <p className="text-xs font-mono text-muted-foreground mb-1">{payload[0].payload.displayDate}</p>
          <p className="text-lg font-mono font-bold text-foreground">
            ${payload[0].value.toFixed(2)}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex items-center gap-4 pb-4">
        <Link href="/opportunities">
          <Button variant="ghost" size="icon" className="shrink-0 hover:bg-secondary">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl md:text-4xl font-bold font-sans tracking-tight">
              {history.symbol}
            </h1>
            <Badge variant={getTierVariant(history.tier)} className="text-xs">
              {getTierLabel(history.tier)}
            </Badge>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-muted-foreground font-mono text-sm">
              {history.contractTicker}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Stats */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-border bg-card">
            <CardContent className="p-6 space-y-8">
              <div>
                <div className="flex justify-between items-end mb-2">
                  <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Discount</span>
                  <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Peak</span>
                </div>
                <div className="flex justify-between items-end">
                  <span className="text-5xl font-sans font-bold text-primary">-{history.discountPct.toFixed(1)}%</span>
                  <span className="text-lg font-mono text-muted-foreground line-through">${history.peakPrice.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex justify-between items-center py-3 border-b border-border/50">
                  <span className="text-sm font-mono text-muted-foreground flex items-center gap-2">
                    <TrendingDown className="w-4 h-4" /> Current Price
                  </span>
                  <span className="text-xl font-mono font-bold">${history.currentPrice.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center py-3 border-b border-border/50">
                  <span className="text-sm font-mono text-muted-foreground flex items-center gap-2">
                    <Clock className="w-4 h-4" /> Strike / Expiry
                  </span>
                  <span className="text-sm font-mono text-foreground text-right">
                    ${history.strike} • {format(parseISO(history.expiry), 'MMM d, yyyy')}
                  </span>
                </div>
                <div className="flex justify-between items-center py-3 border-b border-border/50">
                  <span className="text-sm font-mono text-muted-foreground flex items-center gap-2">
                    <BarChart4 className="w-4 h-4" />
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-destructive inline-block" />
                      Peak Date
                    </span>
                  </span>
                  <span className="text-sm font-mono text-foreground text-right">
                    {format(parseISO(history.peakDate), 'MMM d, yyyy')}
                  </span>
                </div>
                {triggerDataPoint && (
                  <div className="flex justify-between items-center py-3 border-b border-border/50">
                    <span className="text-sm font-mono text-muted-foreground flex items-center gap-2">
                      <Zap className="w-4 h-4" />
                      <span className="flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] inline-block" />
                        Triggered
                      </span>
                    </span>
                    <span className="text-sm font-mono text-[#22c55e] text-right font-bold">
                      {format(parseISO(triggerDataPoint.date), 'MMM d, yyyy')}
                    </span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="bg-secondary p-4 border-l-2 border-primary text-sm font-mono text-muted-foreground flex items-start gap-3">
            <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <p>
              This contract has lost {history.discountPct.toFixed(1)}% of its value since its 90-day peak.
              {triggerDataPoint
                ? ` The discount threshold was crossed on ${format(parseISO(triggerDataPoint.date), 'MMM d')} at $${triggerDataPoint.close.toFixed(2)}.`
                : ' High discounts indicate extreme oversold conditions or rapid sentiment shifts.'}{' '}
              Trade with caution.
            </p>
          </div>
        </div>

        {/* Right Column: Chart */}
        <div className="lg:col-span-2">
          <Card className="border-border h-full min-h-[400px]">
            <CardContent className="p-6 h-full flex flex-col">
              <div className="mb-6 flex justify-between items-center">
                <h3 className="font-sans font-bold text-xl">90-Day Price Action</h3>
                <div className="flex items-center gap-5 text-xs font-mono">
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-primary" />
                    <span className="text-muted-foreground">PRICE</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-destructive" />
                    <span className="text-muted-foreground">PEAK</span>
                  </div>
                  {triggerDataPoint && (
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-[#22c55e]" />
                      <span className="text-muted-foreground">TRIGGERED</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 w-full relative min-h-[350px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis
                      dataKey="displayDate"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={30}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => `$${value}`}
                      domain={['auto', 'auto']}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />

                    <Line
                      type="monotone"
                      dataKey="close"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 6, fill: "hsl(var(--primary))", stroke: "hsl(var(--background))", strokeWidth: 2 }}
                    />

                    {/* Red dot + dashed line at peak */}
                    {peakDataPoint && (
                      <ReferenceDot
                        x={peakDataPoint.displayDate}
                        y={peakDataPoint.close}
                        r={7}
                        fill="hsl(var(--destructive))"
                        stroke="hsl(var(--background))"
                        strokeWidth={2}
                      />
                    )}
                    <ReferenceLine
                      y={history.peakPrice}
                      stroke="hsl(var(--destructive))"
                      strokeDasharray="3 3"
                      opacity={0.4}
                    />

                    {/* Green dot at trigger — when the discount threshold was first crossed */}
                    {triggerDataPoint && (
                      <ReferenceDot
                        x={triggerDataPoint.displayDate}
                        y={triggerDataPoint.close}
                        r={7}
                        fill="#22c55e"
                        stroke="hsl(var(--background))"
                        strokeWidth={2}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Exit Scenarios ──────────────────────────────────────────── */}
      <Card className="border-border bg-card">
        <CardContent className="p-6">
          <div className="flex items-center gap-3 mb-1">
            <Target className="w-5 h-5 text-primary" />
            <h3 className="font-sans font-bold text-xl">Exit Scenarios</h3>
          </div>
          <p className="text-xs font-mono text-muted-foreground mb-6">
            Based on partial recovery from your entry price of{" "}
            <span className="text-foreground font-bold">${history.currentPrice.toFixed(2)}</span> toward the{" "}
            <span className="text-destructive font-bold">${history.peakPrice.toFixed(2)}</span> peak.
            You don't need full recovery to make exceptional returns.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-sm font-mono">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left text-xs text-muted-foreground pb-3 pr-6 tracking-widest">SCENARIO</th>
                  <th className="text-left text-xs text-muted-foreground pb-3 pr-6 tracking-widest">RECOVERY</th>
                  <th className="text-left text-xs text-muted-foreground pb-3 pr-6 tracking-widest">EXIT PRICE</th>
                  <th className="text-left text-xs text-muted-foreground pb-3 pr-6 tracking-widest">YOUR GAIN</th>
                  <th className="text-left text-xs text-muted-foreground pb-3 pr-6 tracking-widest">MULTIPLE</th>
                  <th className="text-left text-xs text-muted-foreground pb-3 tracking-widest">HIT?</th>
                </tr>
              </thead>
              <tbody>
                {milestones.map((m) => (
                  <tr
                    key={m.label}
                    className={`border-b border-border/40 hover:bg-secondary/40 transition-colors ${m.hitDate ? "bg-secondary/20" : ""}`}
                  >
                    <td className={`py-4 pr-6 font-bold ${m.color}`}>{m.label}</td>
                    <td className="py-4 pr-6 text-muted-foreground">{(m.recoveryPct * 100).toFixed(0)}% of gap</td>
                    <td className="py-4 pr-6 text-foreground">${m.targetPrice.toFixed(2)}</td>
                    <td className={`py-4 pr-6 font-bold ${m.color}`}>+{m.gainPct.toFixed(0)}%</td>
                    <td className={`py-4 pr-6 font-bold ${m.color}`}>{m.multiple.toFixed(1)}x</td>
                    <td className="py-4">
                      {m.hitDate ? (
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#22c55e] shrink-0" />
                          <span className="text-[#22c55e] text-xs">
                            {format(parseISO(m.hitDate), 'MMM d')}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Circle className="w-4 h-4 text-muted-foreground/40 shrink-0" />
                          <span className="text-muted-foreground/40 text-xs">Not yet</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 bg-secondary p-4 border-l-2 border-border text-xs font-mono text-muted-foreground flex items-start gap-3">
            <Info className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <p>
              A deeply discounted option doesn't need to recover to its peak to deliver strong returns.
              The asymmetry works in your favor: buying at a {history.discountPct.toFixed(0)}% discount means
              even a partial rebound generates multiples on your entry. Consider taking partial profits at
              the Moderate target and letting a portion run to Aggressive. Options near expiry may not have time to recover — confirm DTE before entering.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
