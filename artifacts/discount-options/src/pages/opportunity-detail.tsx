import * as React from "react";
import { useParams, Link } from "wouter";
import { useGetOpportunityHistory, getGetOpportunityHistoryQueryKey } from "@workspace/api-client-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, ReferenceDot, ReferenceLine } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ArrowLeft, Loader2, Info, TrendingDown, Clock, BarChart4, Zap, Target,
  CheckCircle2, Circle, TrendingUp, Minus, AlertTriangle, ShieldAlert,
  BookOpen, DollarSign, Ban, Scale, Flame, Timer,
} from "lucide-react";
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
  const isYolo       = tier === "yolo";
  const isShortDated = tier === "short-dated";
  const isBFPlus     = tier === "black-friday-plus";
  const isBF         = tier === "black-friday";
  const isWeekend    = tier === "weekend";

  const trendUp   = trend === "up";
  const trendFlat = trend === "flat";
  const trendDown = trend === "down";

  // ── DTE urgency tier
  const dteEmergency = dte <= 5;
  const dteCritical  = dte > 5  && dte <= 10;
  const dteWarning   = dte > 10 && dte <= 20;
  const dteHealthy   = dte > 20;

  // ── Sizing copy
  const sizingCopy = isYolo
    ? { size: "0.5–1% of account", note: "This is a lottery ticket, not an investment. Size for total loss — because that outcome is very real. If it works, it works big. If not, you lose the whole thing. That's the deal." }
    : isShortDated
    ? { size: "1–2% of account", note: "Treat this as a speculative position. Short-dated options can expire worthless — size accordingly. Never risk money you can't lose entirely." }
    : isBFPlus
    ? { size: "2–4% of account", note: "Extreme discounts carry extreme uncertainty. The asymmetry is real but so is the risk of zero. Keep individual sizing modest even if the setup looks perfect." }
    : isBF
    ? { size: "3–5% of account", note: "This is a real setup with meaningful asymmetry. You can take a proper position but stay disciplined — no single trade should threaten the account." }
    : { size: "2–4% of account", note: "Moderate conviction. Real discount but not extreme — size reflects that. Scale in rather than going full size immediately." };

  // ── Averaging down logic
  type AvgDown = { verdict: "no" | "conditional" | "yes"; headline: string; detail: string; color: string };
  const avgDown: AvgDown = (() => {
    if (isYolo) return {
      verdict: "no",
      headline: "Absolutely not.",
      detail: `With ${dte} day${dte === 1 ? "" : "s"} left, there is no time for a trade to "work out." Adding more to a YOLO position that's going against you means you're throwing more money at a position that is almost certainly expiring worthless. Hold what you have or cut it. That's your only move.`,
      color: "border-red-500/50 bg-red-500/8",
    };
    if (isShortDated) return {
      verdict: "no",
      headline: "Do not average down.",
      detail: `With ${dte} days left, theta (time decay) is accelerating every day — it costs more to hold than the day before. Adding more capital to a declining short-dated position doubles your risk on a shrinking clock. If this goes against you, hold what you have or cut the loss. Never add.`,
      color: "border-red-500/40 bg-red-500/5",
    };
    if (trendDown) return {
      verdict: "no",
      headline: "Not yet — stock is still falling.",
      detail: `The underlying is still in a downtrend. An option can't recover until the stock finds its floor. Averaging down while the stock continues lower just means you're buying into a falling knife at multiple points. Wait for the stock trend to shift to consolidating or recovering before considering an add.`,
      color: "border-red-500/40 bg-red-500/5",
    };
    if (dteEmergency || dteCritical) return {
      verdict: "no",
      headline: "Too close to expiry — do not add.",
      detail: `Even if the stock is recovering, with only ${dte} days left theta will destroy the value of any add before the recovery can materialize. Adding here is throwing money at a position with almost no time to work.`,
      color: "border-red-500/40 bg-red-500/5",
    };
    if (trendFlat && !isBFPlus) return {
      verdict: "conditional",
      headline: "Wait — stock hasn't picked a direction yet.",
      detail: `The underlying is consolidating. That's better than declining but it's not a green light to add. Hold your current position and watch for the stock to break higher. Once it shows a clear recovery move, you can evaluate adding. Adding too early into a consolidation often means averaging into continued weakness.`,
      color: "border-amber-500/40 bg-amber-500/5",
    };
    if (trendUp && isBFPlus && dte >= 45) return {
      verdict: "yes",
      headline: "Yes — this setup supports adding.",
      detail: `Stock recovering + ${dte} DTE + 75%+ discount = one of the best averaging-down setups you'll find. Your average price gets dramatically better on each add. Keep additions smaller than your original position (don't pile in) and set a total max size before you start adding. Scale in, don't go all-in at once.`,
      color: "border-emerald-500/40 bg-emerald-500/5",
    };
    if (trendUp && isBF && dte >= 35) return {
      verdict: "yes",
      headline: "Yes — with discipline.",
      detail: `Stock is recovering and you have ${dte} days for it to play out. You can add, but keep the add no larger than your original position size. Set a firm total max before you add a single dollar more — once you hit that max, no more adds regardless of what happens. Averaging down works when you're systematic, not emotional.`,
      color: "border-emerald-500/40 bg-emerald-500/5",
    };
    if (trendUp && isWeekend && dte >= 25) return {
      verdict: "conditional",
      headline: "Possibly — proceed carefully.",
      detail: `Stock recovering and you have ${dte} days, but Weekend-tier discounts (40-59%) are moderate. The setup is real but you're not at the deepest discount levels where averaging down has the most mathematical edge. If you add, keep it small — no more than 50% of your original size. Treat it as a modest improvement to your average, not a full reload.`,
      color: "border-amber-500/40 bg-amber-500/5",
    };
    return {
      verdict: "conditional",
      headline: "Hold — conditions aren't ideal for adding yet.",
      detail: `The setup needs more time or a clearer stock recovery signal before averaging down makes sense. Hold what you have, let the position breathe, and reassess in a few days. Patience here is the play.`,
      color: "border-amber-500/40 bg-amber-500/5",
    };
  })();

  // ── Exit plan copy
  const exitPlan = isYolo
    ? [
        { step: "1", action: "First green candle / +50% gain", do: "Sell the whole position.", why: "With 1-6 DTE, a 50% gain is outstanding. Theta will eat it back faster than you think. First green = take money." },
        { step: "2", action: "If it doubles (+100%)", do: "Close immediately — do not hold for more.", why: "A 2x on a YOLO play is the target. It is not the starting point. Getting greedy turns winners into zeros." },
        { step: "3", action: "1 DTE rule", do: "Exit everything 1 day before expiry — no exceptions.", why: "The last day is when options go binary. They either expire worthless or they don't. Don't gamble on that coin flip with real money." },
      ]
    : isShortDated
    ? [
        { step: "1", action: "Hit Conservative target", do: "Sell 50% of your position immediately.", why: "Lock in a win. Short-dated options can reverse fast — guaranteed profit in hand beats a potential 2x." },
        { step: "2", action: "Remaining 50%", do: "Ride to Moderate target, then close everything.", why: "Don't get greedy with short-dated. The Moderate target on a short-dated play is usually more than enough." },
        { step: "3", action: "3 DTE rule", do: "Exit whatever's left at 3 DTE — no exceptions.", why: "Inside 3 days theta is ruthless. Even an option that's up can collapse in hours. Take the money." },
      ]
    : isBFPlus
    ? [
        { step: "1", action: "Conservative target hit", do: "Take 25% off the table.", why: "Protect a partial win. 75%+ discounts deserve patience but also deserve protection." },
        { step: "2", action: "Moderate target hit", do: "Take another 25%. Hold remaining 50%.", why: "You're now playing with pure profit on half the position. Let it run." },
        { step: "3", action: "Aggressive target hit", do: "Take another 25%. Let the final 25% ride to Full Recovery.", why: "This is where the real multiples live. Only possible because you protected earlier profits." },
        { step: "4", action: "20 DTE remaining", do: "Close everything regardless of where targets are.", why: "Don't hold a long-dated option into its final 3 weeks — theta takes over and recovery potential drops." },
      ]
    : isBF
    ? [
        { step: "1", action: "Conservative target hit", do: "Sell 33% of position.", why: "A guaranteed partial win changes your psychology — you can let the rest run without panic." },
        { step: "2", action: "Moderate target hit", do: "Sell another 33%.", why: "Two-thirds banked. The final third is pure upside with no stress attached." },
        { step: "3", action: "Final 33%", do: "Run it to Aggressive or Full Recovery.", why: "This is the asymmetric payoff you came for. Let it work." },
        { step: "4", action: "20 DTE rule", do: "Close everything at 20 DTE if targets haven't hit.", why: "Theta cost accelerates fast in the final 3 weeks. Cut the clock risk." },
      ]
    : [
        { step: "1", action: "Conservative target hit", do: "Sell 50% of position.", why: "Weekend-tier plays are more moderate — take the half-profit quickly and reduce risk." },
        { step: "2", action: "Remaining 50%", do: "Hold to Moderate target, then close all.", why: "2x+ is a great outcome on a 40%+ discounted option. Don't let it become a loss by holding too long." },
        { step: "3", action: "20 DTE rule", do: "Exit everything at 20 DTE if Moderate hasn't hit.", why: "Moderate-discount plays need the underlying to move meaningfully. If it hasn't by 20 DTE, it's not happening." },
      ];

  // ── Stop rule
  const stopCopy = isYolo
    ? { pct: "40–50%", detail: `Set a mental stop at 40-50% loss from entry. Below that, it's almost certainly expiring worthless anyway — the stop just formalizes what the market has already told you. A half-loss now is better than a full loss in ${dte} day${dte === 1 ? "" : "s"}.` }
    : isShortDated
    ? { pct: "40–50%", detail: `Set a mental stop at 40-50% loss from your entry. Below that level, theta is winning and the option will likely expire worthless. A small loss is always better than a total loss.` }
    : isBFPlus
    ? { pct: "50%", detail: `Deep discounts can go deeper — give the position room. But 50% loss from YOUR entry is the absolute limit. Beyond that, the math has broken down. Cut it.` }
    : { pct: "40%", detail: `If the position drops 40% from your entry price and the stock trend is still "declining," exit. The setup has failed at that point — preserving capital beats riding a broken trade.` };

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
      case 'yolo':              return 'yolo';
      case 'weekend':           return 'weekend';
      case 'black-friday':      return 'blackFriday';
      case 'black-friday-plus': return 'blackFridayPlus';
      case 'short-dated':       return 'shortDated';
      default: return 'outline';
    }
  };

  const getTierLabel = (tier: string) => {
    switch (tier) {
      case 'yolo':              return '🔥 YOLO (1-6 DTE)';
      case 'weekend':           return 'WEEKEND DEAL (40%+)';
      case 'black-friday':      return 'BLACK FRIDAY (60%+)';
      case 'black-friday-plus': return 'BLACK FRIDAY PLUS (75%+)';
      case 'short-dated':       return 'SHORT DATED';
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
