import * as React from "react";
import { useParams, Link } from "wouter";
import { useGetOpportunityHistory, getGetOpportunityHistoryQueryKey } from "@workspace/api-client-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, ReferenceDot, ReferenceLine, ReferenceArea } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useState as useStateLocal } from "react";
import {
  ArrowLeft, Loader2, Info, TrendingDown, Clock, BarChart4, Zap, Target,
  CheckCircle2, Circle, TrendingUp, Minus, AlertTriangle, ShieldAlert,
  BookOpen, DollarSign, Ban, Scale, Flame, Timer, ChevronDown,
} from "lucide-react";

// ── Collapsible "What does this mean?" toggle ─────────────────────────────────
function InfoToggle({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useStateLocal(false);
  return (
    <div className="border-t border-border/50 pt-2 mt-1">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/60 hover:text-muted-foreground transition-colors"
      >
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
        {open ? "Hide" : "What does this mean?"}
      </button>
      {open && (
        <p className="mt-1.5 text-[10px] font-mono text-muted-foreground leading-relaxed">
          {children}
        </p>
      )}
    </div>
  );
}
import { format, parseISO } from "date-fns";

// ─── Trade Playbook ────────────────────────────────────────────────────────────

interface PlaybookProps {
  tier: string;
  dte: number;
  discountPct: number;
  trend: string | null | undefined;
  pctOffLow: number | null | undefined;
}

function TradePlaybook({ tier, dte, discountPct, trend, pctOffLow }: PlaybookProps) {
  // Tier-based flags
  const isBounce   = tier === "bounce";   // 3-13 DTE — quick snap-back plays
  const isSwing    = tier === "swing";    // 14-45 DTE — standard bounce trade
  const isPosition = tier === "position"; // 46+ DTE — longer runway thesis

  // DTE sub-buckets (drive more fine-grained logic within each tier)
  const isVeryShort = dte <= 5;   // inside 5 days — theta is brutal
  const isShort     = dte <= 13;  // bounce tier range
  const isMedium    = dte <= 45;  // swing tier range

  const trendUp   = trend === "up";
  const trendFlat = trend === "flat";
  const trendDown = trend === "down";

  // ── DTE urgency tier
  const dteEmergency = dte <= 5;
  const dteCritical  = dte > 5  && dte <= 10;
  const dteWarning   = dte > 10 && dte <= 20;
  const dteHealthy   = dte > 20;

  // ── Sizing copy — driven by DTE band (the real risk dimension)
  const sizingCopy = isVeryShort
    ? { size: "0.5–1% of account", note: `${dte} DTE is short — size for total loss. These can go to zero in a single bad session. If it works it pays fast; if not, you lose the whole thing. That's the trade.` }
    : isShort
    ? { size: "1–2% of account", note: "Short-dated options expire worthless more often than most traders expect. Keep size small and defined — never risk more than you can lose entirely. The asymmetry is real but so is the zero risk." }
    : isSwing
    ? { size: "2–4% of account", note: "Swing setups with a few weeks of runway deserve a real position. Still keep it defined — no single trade should threaten the account. Scale in rather than going full size immediately." }
    : { size: "3–5% of account", note: "Position-tier plays have the most time to work and the most room for the stock to recover. You can size up modestly, but stay disciplined. Even the best discounted option can drift further before it bounces." };

  // ── Averaging down logic
  type AvgDown = { verdict: "no" | "conditional" | "yes"; headline: string; detail: string; color: string };
  const avgDown: AvgDown = (() => {
    // Hard no: very short DTE regardless of anything else
    if (isVeryShort) return {
      verdict: "no",
      headline: "Absolutely not.",
      detail: `With ${dte} day${dte === 1 ? "" : "s"} left, there is no time for a trade to recover. Adding capital to a failing position this close to expiry means you're almost certainly throwing it away. Hold what you have or cut it.`,
      color: "border-red-500/50 bg-red-500/8",
    };
    // Hard no: stock still falling
    if (trendDown) return {
      verdict: "no",
      headline: "Not yet — stock is still falling.",
      detail: `The underlying hasn't found its floor. An option can't recover while the stock is still declining. Wait for the stock to stabilize (consolidating) or show a clear reversal before considering any add.`,
      color: "border-red-500/40 bg-red-500/5",
    };
    // Hard no: inside 10 DTE even if stock has stabilized
    if (dteCritical) return {
      verdict: "no",
      headline: "Too close to expiry — do not add.",
      detail: `Even with the stock stabilizing, ${dte} days doesn't give the recovery enough time to translate into premium. Adding here means buying theta decay as much as buying upside.`,
      color: "border-red-500/40 bg-red-500/5",
    };
    // Position tier + uptrend + good DTE = best avg-down scenario
    if (trendUp && isPosition && dte >= 60) return {
      verdict: "yes",
      headline: "Yes — strong case for averaging down.",
      detail: `Stock recovering + ${dte} DTE + position-tier discount = one of the best averaging-down setups in the playbook. Your average drops meaningfully on each add. Keep additions smaller than your original position and set a total max before starting — once you hit it, no more adds.`,
      color: "border-emerald-500/40 bg-emerald-500/5",
    };
    // Swing tier + uptrend + good DTE
    if (trendUp && isSwing && dte >= 25) return {
      verdict: "yes",
      headline: "Yes — with discipline.",
      detail: `Stock is recovering and you have ${dte} days of runway. You can add, but keep the add no larger than your original position. Set a firm total max before adding a single dollar more — once you hit it, stop regardless of what happens next.`,
      color: "border-emerald-500/40 bg-emerald-500/5",
    };
    // Consolidating — conditional
    if (trendFlat) return {
      verdict: "conditional",
      headline: "Wait — stock hasn't broken either way yet.",
      detail: `Consolidation is better than declining but not a green light. Hold your current position, watch for a clear directional move up, then evaluate. Averaging into continued sideways chop just burns time value.`,
      color: "border-amber-500/40 bg-amber-500/5",
    };
    return {
      verdict: "conditional",
      headline: "Hold — conditions aren't right yet.",
      detail: `The setup needs either more time or a clearer stock recovery signal. Let the position breathe and reassess in a few days. Patience here is the play.`,
      color: "border-amber-500/40 bg-amber-500/5",
    };
  })();

  // ── Exit plan — DTE-driven, not tier-driven
  const exitPlan = isVeryShort
    ? [
        { step: "1", action: "Any +50% gain", do: "Sell the entire position.", why: `With ${dte} DTE, +50% is outstanding. Theta will eat it back in hours. First green candle of real size = take the money.` },
        { step: "2", action: "+100% gain", do: "Close immediately. Don't hold for more.", why: "A 2x this close to expiry is the target, not the starting point. Greed at this DTE turns winners into zeros." },
        { step: "3", action: "Hard rule", do: "Exit the day before expiry — no exceptions.", why: "The final day goes binary: full value or zero. Don't gamble on that coin flip with real money." },
      ]
    : isShort
    ? [
        { step: "1", action: "Conservative target hit (+50%)", do: "Sell 50% of your position.", why: "Lock in a guaranteed partial win. Short-dated options reverse fast — money in hand beats a potential 2x." },
        { step: "2", action: "Remaining 50%", do: "Ride to Moderate target, then close everything.", why: "The Moderate target on a bounce play is usually the right exit. Don't push for the full recovery." },
        { step: "3", action: "3 DTE rule", do: "Exit all remaining at 3 DTE — no exceptions.", why: "Inside 3 days theta is ruthless. Even winning positions can collapse in hours. Take the money." },
      ]
    : isSwing
    ? [
        { step: "1", action: "Conservative target hit (+50%)", do: "Take 33% off the table.", why: "A guaranteed partial win lets you hold the rest without stress. Protection first." },
        { step: "2", action: "Moderate target hit (+100%)", do: "Sell another 33%.", why: "Two-thirds banked. The final third is pure upside with no pressure attached." },
        { step: "3", action: "Final 33%", do: "Run to Aggressive target, then close all.", why: "This is the asymmetric payoff swing trades are built for. Let it work — but don't get religious about it." },
        { step: "4", action: "20 DTE rule", do: "Close everything at 20 DTE if Moderate hasn't hit.", why: "Theta accelerates in the final 3 weeks. If it hasn't moved by then, it's not moving for you." },
      ]
    : [
        // Position tier (46+ DTE)
        { step: "1", action: "Conservative target hit (+50%)", do: "Take 25% off the table.", why: "Protect a partial win. Position plays deserve patience — but they also deserve protection." },
        { step: "2", action: "Moderate target hit (+100%)", do: "Take another 25%. Hold remaining 50%.", why: "You're now playing with pure profit on half. Let the rest run." },
        { step: "3", action: "Aggressive target hit (+200%)", do: "Take another 25%. Let the final 25% ride.", why: "This is where the real multiples live in a position trade. Only possible because you protected earlier." },
        { step: "4", action: "30 DTE remaining", do: "Close everything if Moderate target hasn't hit.", why: "Don't hold a discounted option into its final month — theta takes over and kills your edge." },
      ];

  // ── Stop rule
  const stopCopy = isVeryShort
    ? { pct: "40–50%", detail: `Set a mental stop at 40-50% loss from entry. Below that with ${dte} DTE remaining, the position is almost certainly expiring worthless. The stop formalizes what the market is telling you.` }
    : isShort
    ? { pct: "40%", detail: `If the position drops 40% from your entry and the stock hasn't stabilized, exit. Short-dated options can't recover once theta takes over — a defined loss now is better than a total loss later.` }
    : isSwing
    ? { pct: "40%", detail: `Exit if the position drops 40% from entry and the stock trend is still "declining." The setup has failed at that point. Preserving capital beats riding a broken trade.` }
    : { pct: "50%", detail: `Position plays can absorb more volatility — give them room. But 50% loss from YOUR entry is the absolute limit. Beyond that, the original thesis has broken down. Cut it cleanly.` };

  const VerdictIcon = avgDown.verdict === "yes" ? CheckCircle2 : avgDown.verdict === "no" ? Ban : AlertTriangle;
  const verdictColor = avgDown.verdict === "yes" ? "text-emerald-400" : avgDown.verdict === "no" ? "text-red-400" : "text-amber-400";

  return (
    <Card className="border-border bg-card">
      <CardContent className="p-6 space-y-6">
        <div className="flex items-center gap-3 pb-2 border-b border-border">
          <BookOpen className="w-5 h-5 text-primary" />
          <h3 className="font-sans font-bold text-xl">Trade Playbook</h3>
          <span className="text-xs font-mono text-muted-foreground ml-auto">Specific to this setup</span>
        </div>

        {/* ── DTE Urgency Banner */}
        {dteEmergency && (
          <div className="flex items-start gap-3 p-4 border border-red-500/50 bg-red-500/10 rounded-sm">
            <Flame className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-400 mb-1">Emergency Zone — {dte} DTE</p>
              <p className="text-xs font-mono text-muted-foreground">
                Inside 5 days, theta decay is brutal. Take any profit you have. If you're underwater, evaluate
                whether to cut immediately or hold for a last-chance move — but do not hold into expiry hoping for a miracle.
                Close the position before the last day.
              </p>
            </div>
          </div>
        )}
        {dteCritical && !dteEmergency && (
          <div className="flex items-start gap-3 p-4 border border-orange-500/40 bg-orange-500/5 rounded-sm">
            <Timer className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-orange-400 mb-1">Clock Running — {dte} DTE</p>
              <p className="text-xs font-mono text-muted-foreground">
                Single digits on the clock. Theta is accelerating every day. Prioritize the Conservative exit target.
                Do not add to this position. Manage for a clean exit, not a homerun.
              </p>
            </div>
          </div>
        )}
        {dteWarning && (
          <div className="flex items-start gap-3 p-4 border border-amber-500/30 bg-amber-500/5 rounded-sm">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-400 mb-1">Time Is a Factor — {dte} DTE</p>
              <p className="text-xs font-mono text-muted-foreground">
                20 days or fewer is when you need to start tightening your plan. If the stock isn't recovering,
                consider taking a partial exit now rather than waiting. Don't let a recoverable situation become a max loss.
              </p>
            </div>
          </div>
        )}

        {/* ── Stock Trend Banner */}
        {trendDown && (
          <div className="flex items-start gap-3 p-4 border border-red-500/30 bg-red-500/5 rounded-sm">
            <TrendingDown className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-400 mb-1">Stock Still Declining</p>
              <p className="text-xs font-mono text-muted-foreground">
                The underlying hasn't found its floor yet. This is the single biggest risk factor for this trade.
                An option cannot recover while the stock is still falling. Watch for the stock to stabilize before
                getting aggressive. {pctOffLow != null ? `Currently ${pctOffLow.toFixed(1)}% above its recent low — but trend is still down.` : ""}
              </p>
            </div>
          </div>
        )}
        {trendUp && (
          <div className="flex items-start gap-3 p-4 border border-emerald-500/30 bg-emerald-500/5 rounded-sm">
            <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-emerald-400 mb-1">Stock Recovering{pctOffLow ? ` · +${pctOffLow.toFixed(1)}% off low` : ""}</p>
              <p className="text-xs font-mono text-muted-foreground">
                The underlying is bouncing off its low with upside momentum. This is the catalyst that makes the discount
                worthwhile — the stock moving in your favor is what will drive the option's recovery.
                {dte > 20 ? " With good DTE remaining, this is a well-positioned setup." : " Keep an eye on your exit targets."}
              </p>
            </div>
          </div>
        )}
        {trendFlat && (
          <div className="flex items-start gap-3 p-4 border border-amber-500/30 bg-amber-500/5 rounded-sm">
            <Minus className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-400 mb-1">Stock Consolidating{pctOffLow ? ` · +${pctOffLow.toFixed(1)}% off low` : ""}</p>
              <p className="text-xs font-mono text-muted-foreground">
                The stock has stopped falling but hasn't started recovering yet. That's a holding pattern — better than
                declining, but you need to see a real directional move before this option can rally meaningfully.
                Be patient and watch for the break.
              </p>
            </div>
          </div>
        )}

        {/* ── Two-col: Sizing + Stop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 border border-border bg-secondary/20 space-y-2">
            <div className="flex items-center gap-2 mb-3">
              <DollarSign className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Position Sizing</span>
            </div>
            <p className="text-lg font-bold font-mono text-foreground">{sizingCopy.size}</p>
            <p className="text-xs font-mono text-muted-foreground leading-relaxed">{sizingCopy.note}</p>
          </div>

          <div className="p-4 border border-border bg-secondary/20 space-y-2">
            <div className="flex items-center gap-2 mb-3">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Mental Stop Loss</span>
            </div>
            <p className="text-lg font-bold font-mono text-amber-400">-{stopCopy.pct} from entry</p>
            <p className="text-xs font-mono text-muted-foreground leading-relaxed">{stopCopy.detail}</p>
          </div>
        </div>

        {/* ── Averaging Down — Full width, most prominent */}
        <div className={`p-5 border rounded-sm ${avgDown.color}`}>
          <div className="flex items-start gap-3 mb-3">
            <VerdictIcon className={`w-5 h-5 shrink-0 mt-0.5 ${verdictColor}`} />
            <div>
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-1">If It Goes Against You — Average Down?</p>
              <p className={`text-base font-bold ${verdictColor}`}>{avgDown.headline}</p>
            </div>
          </div>
          <p className="text-sm font-mono text-muted-foreground leading-relaxed pl-8">{avgDown.detail}</p>
        </div>

        {/* ── Exit Plan */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-primary" />
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Exit Plan — Staged Profit Taking</span>
          </div>
          <div className="space-y-2">
            {exitPlan.map((step) => (
              <div key={step.step} className="flex gap-4 p-4 border border-border/60 bg-secondary/10 hover:bg-secondary/20 transition-colors">
                <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5">
                  {step.step}
                </div>
                <div className="space-y-1 flex-1">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                    <span className="text-xs font-mono text-muted-foreground uppercase tracking-wide">{step.action}</span>
                    <span className="hidden sm:block text-muted-foreground/30">→</span>
                    <span className="text-sm font-bold font-mono text-foreground">{step.do}</span>
                  </div>
                  <p className="text-xs font-mono text-muted-foreground leading-relaxed">{step.why}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Footer note */}
        <div className="bg-secondary/30 p-4 border-l-2 border-border text-xs font-mono text-muted-foreground flex items-start gap-3">
          <Info className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
          <p>
            Options trading involves substantial risk and is not suitable for all investors. This playbook is
            educational guidance based on the structure of this specific setup — it is not financial advice.
            Always trade within your means and confirm DTE and liquidity before entering any position.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main Detail Page ──────────────────────────────────────────────────────────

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
      case 'bounce':   return 'bounce';
      case 'swing':    return 'swing';
      case 'position': return 'position';
      default: return 'outline';
    }
  };

  const getTierLabel = (tier: string) => {
    switch (tier) {
      case 'bounce':   return '⚡ BOUNCE (3-13 DTE)';
      case 'swing':    return '📈 SWING (14-45 DTE)';
      case 'position': return '🏦 POSITION (46+ DTE)';
      default: return tier.toUpperCase();
    }
  };

  // Live DTE from route (computed at request time) or fallback from expiry
  const h = history as any;
  const dte: number = h.dte != null
    ? h.dte
    : Math.round((new Date(history.expiry).getTime() - Date.now()) / 86400000);
  const underlyingTrend: string | null    = h.underlyingTrend ?? null;
  const underlyingPctOffLow: number | null = h.underlyingPctOffLow ?? null;

  // Format chart data
  const chartData = history.bars.map((bar: any) => ({
    ...bar,
    parsedDate: parseISO(bar.date),
    displayDate: format(parseISO(bar.date), 'MMM d'),
  }));

  // chartDataMin used later to compute the y-axis domain anchor
  const chartDataMin = chartData.reduce((min: number, b: any) => Math.min(min, b.close as number), Infinity);

  // Peak: red dot — the high water mark
  const peakDataPoint = chartData.find((b: any) => b.date === history.peakDate || b.date.startsWith(history.peakDate.split('T')[0]));

  // Milestone hit detection
  const scanStart = h.triggerDate ?? history.peakDate;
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

  // Trigger green dot
  let triggerDataPoint: typeof chartData[number] | undefined = undefined;
  if (h.triggerDate) {
    triggerDataPoint = chartData.find((b: any) => b.date === h.triggerDate);
  }
  if (!triggerDataPoint) {
    const tierMultiplier = history.tier === 'position' ? 0.55 : history.tier === 'swing' ? 0.60 : 0.65;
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

  // ── Discount Period ──────────────────────────────────────────────────────
  // How long AFTER the signal fires is it still valid to enter?
  // Bounce (3-13 DTE):  window = min(3d, ~35% of DTE)  — must enter same/next session
  // Swing (14-45 DTE):  window = min(10d, ~25% of DTE) — up to a week
  // Position (46+ DTE): window = min(21d, ~20% of DTE) — up to three weeks
  const triggerDateStr = h.triggerDate as string | null;
  const periodDays =
    history.tier === 'bounce'   ? Math.min(3,  Math.max(1, Math.round(dte * 0.35))) :
    history.tier === 'swing'    ? Math.min(10, Math.max(3, Math.round(dte * 0.25))) :
    /* position */                Math.min(21, Math.max(7, Math.round(dte * 0.20)));

  const periodStart = triggerDateStr
    ? (() => { const d = new Date(triggerDateStr + "T12:00:00"); return d; })()
    : null;
  const periodEnd = periodStart
    ? new Date(periodStart.getTime() + periodDays * 86400000)
    : null;

  const todayMid = new Date();
  todayMid.setHours(12, 0, 0, 0);

  const daysIntoWindow = periodStart
    ? Math.max(0, Math.round((todayMid.getTime() - periodStart.getTime()) / 86400000))
    : 0;
  const daysLeft = periodEnd
    ? Math.round((periodEnd.getTime() - todayMid.getTime()) / 86400000)
    : 0;
  const periodWindowPct = periodDays > 0
    ? Math.min(100, Math.max(0, (daysIntoWindow / periodDays) * 100))
    : 0;

  const periodStatus: 'open' | 'closing' | 'expired' =
    !periodEnd         ? 'expired'  :
    todayMid > periodEnd ? 'expired' :
    daysLeft <= 1      ? 'closing'  : 'open';

  // Map period dates to chart x-axis displayDate values
  const periodStartDisplayDate = triggerDataPoint?.displayDate ?? null;
  const periodEndDisplayDate = (() => {
    if (!periodEnd) return null;
    const endStr = periodEnd.toISOString().slice(0, 10);
    let last: string | null = null;
    for (const b of chartData) {
      if (b.date <= endStr) last = b.displayDate;
    }
    return last ?? chartData[chartData.length - 1]?.displayDate ?? null;
  })();

  // ── Discount Zone ────────────────────────────────────────────────────────
  // Zone ceiling = trigger price (the max you should pay — buying above it means
  // you're not actually getting the discount the thesis requires).
  // Zone floor = how much further it can reasonably fall before the trade breaks.
  //   bounce   (3-13 DTE):  floor = ceiling × 0.68  (32% more = too far gone)
  //   swing   (14-45 DTE):  floor = ceiling × 0.62  (38% more — swing can absorb more)
  //   position (46+ DTE):   floor = ceiling × 0.52  (48% more — position play has time)
  const zoneCeiling: number =
    h.triggerPrice != null ? Number(h.triggerPrice)
    : triggerDataPoint ? triggerDataPoint.close
    : history.currentPrice * 1.20; // fallback: 20% above current

  const zoneFloorMultiplier =
    history.tier === 'position' ? 0.52
    : history.tier === 'swing'  ? 0.62
    : 0.68;
  const staticZoneFloor = zoneCeiling * zoneFloorMultiplier;

  // Anchor the y-axis domain by injecting a hidden value into the last bar.
  // Recharts always includes all Line dataKeys in its domain calculation,
  // so a transparent Line on this field reliably pulls the domain down.
  // Dense anchor on every bar — Recharts skips sparse/undefined values in domain calc
  const yAxisAnchor = Math.min(chartDataMin, staticZoneFloor) * 0.82;
  const chartDataWithAnchor = chartData.map((b: any) => ({
    ...b,
    _domainAnchor: yAxisAnchor,
  }));

  // Zone status — uses static floor only; window countdown handles urgency
  const zoneFloor   = staticZoneFloor;
  const inZone      = history.currentPrice <= zoneCeiling && history.currentPrice >= zoneFloor;
  const aboveZone   = history.currentPrice > zoneCeiling;
  const belowFloor  = history.currentPrice < zoneFloor;

  // Position within zone as 0-100% (0 = at floor, 100 = at ceiling)
  const zoneRangePct = zoneCeiling - zoneFloor > 0
    ? Math.max(0, Math.min(100, ((history.currentPrice - zoneFloor) / (zoneCeiling - zoneFloor)) * 100))
    : 50;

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
                    <Timer className="w-4 h-4" /> Days to Expiry
                  </span>
                  <span className={`text-sm font-mono font-bold ${dte <= 5 ? "text-red-400" : dte <= 10 ? "text-orange-400" : dte <= 20 ? "text-amber-400" : "text-foreground"}`}>
                    {dte} DTE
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
                {underlyingTrend && (
                  <div className="flex justify-between items-center py-3">
                    <span className="text-sm font-mono text-muted-foreground flex items-center gap-2">
                      {underlyingTrend === "up" ? <TrendingUp className="w-4 h-4" /> : underlyingTrend === "down" ? <TrendingDown className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
                      Stock Trend
                    </span>
                    <span className={`text-sm font-mono font-bold ${underlyingTrend === "up" ? "text-emerald-400" : underlyingTrend === "down" ? "text-red-400" : "text-amber-400"}`}>
                      {underlyingTrend === "up" ? "Recovering" : underlyingTrend === "down" ? "Declining" : "Consolidating"}
                      {underlyingPctOffLow != null && underlyingPctOffLow > 0 ? ` +${underlyingPctOffLow.toFixed(1)}%` : ""}
                    </span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* ── Discount Zone Status Card ──────────────────────── */}
          <Card className={`border ${
            inZone     ? "border-emerald-500/40 bg-emerald-500/5" :
            aboveZone  ? "border-amber-500/40 bg-amber-500/5" :
            belowFloor ? "border-red-500/40 bg-red-500/5" :
            "border-border bg-card"
          }`}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Discount Zone</span>
                <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-sm border ${
                  inZone     ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" :
                  aboveZone  ? "text-amber-400 border-amber-500/40 bg-amber-500/10" :
                  "text-red-400 border-red-500/40 bg-red-500/10"
                }`}>
                  {inZone ? "✓ IN ZONE" : aboveZone ? "↑ ABOVE ZONE" : "↓ BELOW FLOOR"}
                </span>
              </div>

              {/* Zone bar */}
              <div className="relative h-6 rounded-sm overflow-hidden bg-secondary border border-border">
                {/* Green zone band */}
                <div className="absolute inset-0 bg-emerald-500/15" />
                {/* Current price indicator */}
                {inZone && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-emerald-400"
                    style={{ left: `${zoneRangePct}%` }}
                  />
                )}
                {/* Labels */}
                <div className="absolute inset-0 flex items-center justify-between px-2">
                  <span className="text-[9px] font-mono text-amber-400/80">FLOOR ${zoneFloor.toFixed(2)}</span>
                  <span className="text-[9px] font-mono text-emerald-400/80">CEIL ${zoneCeiling.toFixed(2)}</span>
                </div>
              </div>

              {/* Current price vs zone */}
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-muted-foreground">Current</span>
                <span className={`font-bold ${
                  inZone ? "text-emerald-400" : aboveZone ? "text-amber-400" : "text-red-400"
                }`}>
                  ${history.currentPrice.toFixed(2)}
                  {inZone && <span className="text-muted-foreground font-normal ml-1">
                    ({zoneRangePct.toFixed(0)}% into zone)
                  </span>}
                  {aboveZone && <span className="text-muted-foreground font-normal ml-1">
                    (${(history.currentPrice - zoneCeiling).toFixed(2)} above ceiling)
                  </span>}
                  {belowFloor && <span className="text-muted-foreground font-normal ml-1">
                    (${(zoneFloor - history.currentPrice).toFixed(2)} below floor)
                  </span>}
                </span>
              </div>

              {/* Below-floor explicit warning */}
              {belowFloor && (
                <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/40 rounded-sm px-3 py-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-mono font-bold text-red-400">HIGH RISK — SIZE DOWN OR SKIP</p>
                    <p className="text-[10px] font-mono text-red-300/70 mt-0.5">
                      Price is {(zoneFloor - history.currentPrice).toFixed(2)} below the floor. If you enter, use ½ position max.
                    </p>
                  </div>
                </div>
              )}

              <InfoToggle>
                {inZone
                  ? `Entry in zone — you're paying a discounted price within the expected bounce range. The ceiling (${zoneCeiling.toFixed(2)}) is where the thesis first triggered. The floor (${zoneFloor.toFixed(2)}) is the deepest healthy discount for this tier.`
                  : aboveZone
                  ? `Price is above the zone ceiling. Waiting for a pullback below ${zoneCeiling.toFixed(2)} would put you in the discount range the thesis requires.`
                  : `The option has fallen past the typical discount range for this tier. Below the floor the probability of going to zero increases significantly. If you still want exposure, cut size in half.`
                }
              </InfoToggle>
            </CardContent>
          </Card>

          {/* ── Discount Period Card ───────────────────────────── */}
          {periodStart && periodEnd && (
            <Card className={`border ${
              periodStatus === 'open'    ? "border-amber-500/40 bg-amber-500/5" :
              periodStatus === 'closing' ? "border-orange-500/40 bg-orange-500/5" :
              "border-red-500/30 bg-red-500/5"
            }`}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Discount Period</span>
                  <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-sm border ${
                    periodStatus === 'open'    ? "text-amber-400 border-amber-500/40 bg-amber-500/10" :
                    periodStatus === 'closing' ? "text-orange-400 border-orange-500/40 bg-orange-500/10" :
                    "text-red-400 border-red-500/40 bg-red-500/10"
                  }`}>
                    {periodStatus === 'open' ? `✓ OPEN · ${daysLeft}d LEFT` : periodStatus === 'closing' ? "⚡ LAST DAY" : "✗ WINDOW CLOSED"}
                  </span>
                </div>

                {/* Timeline bar: signal → now → period end */}
                <div className="relative h-5 rounded-sm overflow-hidden bg-secondary border border-border">
                  {/* Elapsed portion */}
                  <div
                    className={`absolute top-0 left-0 bottom-0 transition-all ${
                      periodStatus === 'expired' ? "bg-red-500/30" :
                      periodStatus === 'closing' ? "bg-orange-500/40" : "bg-amber-500/30"
                    }`}
                    style={{ width: `${Math.min(100, periodWindowPct)}%` }}
                  />
                  {/* "Now" cursor */}
                  {periodStatus !== 'expired' && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-foreground/50"
                      style={{ left: `${Math.min(99, periodWindowPct)}%` }}
                    />
                  )}
                  <div className="absolute inset-0 flex items-center justify-between px-2 text-[9px] font-mono">
                    <span className="text-emerald-400/80">{format(periodStart, 'MMM d')}</span>
                    <span className={periodStatus === 'expired' ? "text-red-400/80" : "text-amber-400/80"}>
                      {format(periodEnd, 'MMM d')} end
                    </span>
                  </div>
                </div>

                {/* Days summary */}
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-muted-foreground">Window: {periodDays} days</span>
                  <span className={
                    periodStatus === 'open'    ? "text-amber-400" :
                    periodStatus === 'closing' ? "text-orange-400" : "text-red-400"
                  }>
                    {periodStatus === 'expired'
                      ? `Expired ${Math.abs(daysLeft)} day${Math.abs(daysLeft) !== 1 ? 's' : ''} ago`
                      : periodStatus === 'closing'
                      ? "Closes today — enter now or skip"
                      : `Day ${daysIntoWindow + 1} of ${periodDays}`}
                  </span>
                </div>

                <InfoToggle>
                  {periodStatus === 'open'
                    ? `Entry window is open. ${history.tier === 'bounce' ? 'Bounce plays close quickly — act within a day or two.' : history.tier === 'swing' ? 'Swing plays have a week or so.' : 'Position plays give you up to 3 weeks.'} Being in the price zone during the period is what matters — not one or the other.`
                    : periodStatus === 'closing'
                    ? `Last day of the entry window. ${history.tier === 'bounce' ? 'This is a bounce play — time to decide now.' : "If you haven't entered, do it today or let it go."} After the window the setup is no longer fresh.`
                    : `Entry window closed ${Math.abs(daysLeft)} day${Math.abs(daysLeft) !== 1 ? 's' : ''} ago. Even if the price is still in zone, the setup is stale — the thesis has had time to fail or resolve. Skip this one and wait for a fresh signal.`
                  }
                </InfoToggle>
              </CardContent>
            </Card>
          )}

          <div className="bg-secondary p-4 border-l-2 border-primary text-sm font-mono text-muted-foreground flex items-start gap-3">
            <Info className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-mono font-medium text-foreground/80">
                -{history.discountPct.toFixed(1)}% from peak
                {triggerDataPoint ? ` · triggered ${format(parseISO(triggerDataPoint.date), 'MMM d')} at ${triggerDataPoint.close.toFixed(2)}` : ''}
              </p>
              <InfoToggle>
                This contract has lost {history.discountPct.toFixed(1)}% of its value since its 90-day peak.
                {triggerDataPoint
                  ? ` The discount threshold was crossed on ${format(parseISO(triggerDataPoint.date), 'MMM d')} at ${triggerDataPoint.close.toFixed(2)}.`
                  : ' High discounts indicate extreme oversold conditions or rapid sentiment shifts.'}{' '}
                High discounts create asymmetric setups — small recovery = big % gain on the option.
              </InfoToggle>
            </div>
          </div>
        </div>

        {/* Right Column: Chart */}
        <div className="lg:col-span-2">
          <Card className="border-border h-full min-h-[400px]">
            <CardContent className="p-6 h-full flex flex-col">
              <div className="mb-6 flex justify-between items-center flex-wrap gap-3">
                <h3 className="font-sans font-bold text-xl">90-Day Price Action</h3>
                <div className="flex items-center gap-4 text-xs font-mono flex-wrap">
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
                  <div className="flex items-center gap-1.5">
                    <div className="w-8 h-3 rounded-sm bg-[#22c55e]/20 border border-[#22c55e]/40" />
                    <span className="text-muted-foreground">DISCOUNT ZONE</span>
                  </div>
                  {periodStartDisplayDate && (
                    <div className="flex items-center gap-1.5">
                      <div className="w-8 h-3 rounded-sm bg-amber-500/20 border border-amber-500/40" />
                      <span className={periodStatus === 'expired' ? "text-red-400/70" : periodStatus === 'closing' ? "text-amber-400/80" : "text-muted-foreground"}>
                        ENTRY WINDOW{periodStatus === 'expired' ? " (CLOSED)" : periodStatus === 'closing' ? " (CLOSING)" : ""}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="w-full relative" style={{ height: 480 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartDataWithAnchor} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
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
                      tickFormatter={(value) => `${Number(value).toFixed(2)}`}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />

                    {/* ── Entry Window (time band) ───────────────────────── */}
                    {periodStartDisplayDate && periodEndDisplayDate && (
                      <ReferenceArea
                        x1={periodStartDisplayDate}
                        x2={periodEndDisplayDate}
                        fill={periodStatus === 'expired' ? "#ef4444" : "#f59e0b"}
                        fillOpacity={periodStatus === 'expired' ? 0.04 : 0.08}
                      />
                    )}

                    {/* ── Discount Zone shading — uses STATIC floor for full historical context */}
                    <ReferenceArea
                      y1={staticZoneFloor}
                      y2={zoneCeiling}
                      fill="#22c55e"
                      fillOpacity={0.12}
                      ifOverflow="extendDomain"
                    />
                    {/* Zone ceiling — dashed green line (entry trigger) */}
                    <ReferenceLine
                      y={zoneCeiling}
                      stroke="#22c55e"
                      strokeDasharray="4 3"
                      strokeWidth={1.5}
                      opacity={0.6}
                      label={{ value: "ZONE CEILING", position: "insideTopRight", fontSize: 9, fill: "#22c55e", opacity: 0.7 }}
                    />
                    {/* Static zone floor — dashed amber line */}
                    <ReferenceLine
                      y={staticZoneFloor}
                      stroke="#f59e0b"
                      strokeDasharray="2 4"
                      strokeWidth={1}
                      opacity={0.5}
                      label={{ value: "ZONE FLOOR", position: "insideBottomRight", fontSize: 9, fill: "#f59e0b", opacity: 0.6 }}
                    />

                    <Line
                      type="monotone"
                      dataKey="close"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 6, fill: "hsl(var(--primary))", stroke: "hsl(var(--background))", strokeWidth: 2 }}
                    />
                    {/* Invisible anchor: pulls the y-axis domain down to always show the zone */}
                    <Line
                      type="monotone"
                      dataKey="_domainAnchor"
                      stroke="transparent"
                      dot={false}
                      legendType="none"
                      tooltipType="none"
                      isAnimationActive={false}
                    />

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

      {/* ── Trade Playbook ──────────────────────────────────────────── */}
      <TradePlaybook
        tier={history.tier}
        dte={dte}
        discountPct={history.discountPct}
        trend={underlyingTrend}
        pctOffLow={underlyingPctOffLow}
      />
    </div>
  );
}
