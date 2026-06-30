import { useParams } from "wouter";
import { useGetTickerDetail, useGetTickerCandles, useGetAiInsight, getGetTickerDetailQueryKey, getGetTickerCandlesQueryKey, getGetAiInsightQueryKey } from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Candle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  rsi: number;
  isSignalBar?: boolean;
  entryPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
}

type SpreadQuality = "tight" | "normal" | "wide" | "extreme" | "unavailable" | null;
interface OptionSignal {
  contract: string;
  strike: number;
  expiry: string;
  optionType: "call" | "put";
  estimatedGainPct?: number | null;
  estimatedCurrentPrice?: number | null;
  optionEntryPrice?: number | null;
  dataSource?: "polygon" | "yahoo" | "black-scholes" | "unavailable";
  bid?: number | null;
  ask?: number | null;
  spreadPct?: number | null;
  spreadQuality?: SpreadQuality;
  openInterest?: number | null;
  dayVolume?: number | null;
  dataPending?: boolean;
}
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent, formatPrice, formatWinRate, cn } from "@/lib/utils";
import { TierBadge } from "@/components/tier-badge";
import { StatusIndicator } from "@/components/status-indicator";
import { dipLabelForRsi, rsiToDip, dipZoneFor } from "@/components/dip-meter";
import { BarChart2, Activity, ChevronLeft, TrendingUp, ChevronDown, Zap, Lock, Trash2 } from "lucide-react";
import { useIsVip, useAuth } from "@/lib/auth";
import { useDailyUnlock } from "@/hooks/use-daily-unlock";
import { Link } from "wouter";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea, BarChart, Bar, Cell } from "recharts";
import { useRef, useEffect, useState, useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL as string;
function adminHeader(): HeadersInit {
  const token = localStorage.getItem("bdt_session_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}
// Format timestamp in Eastern Time with 12-hour AM/PM
function formatET(d: Date | string | null | undefined, includeDate = true): string {
  if (!d) return "—";
  const opts: Intl.DateTimeFormatOptions = {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  };
  if (includeDate) {
    opts.month = "short";
    opts.day = "numeric";
  }
  return new Intl.DateTimeFormat("en-US", opts).format(new Date(d));
}

function formatDateET(s: string | null | undefined) {
  return formatET(s, true);
}

// ─── Proper SVG Candlestick Chart ───────────────────────────────────────────

interface CandlestickChartProps {
  data: Candle[];
  entryPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  entryTime?: string | null;
  signalResult?: "won" | "lost" | null;
}

function CandlestickChart({ data, entryPrice, stopLoss, takeProfit, entryTime, signalResult }: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 800, h: 300 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(entries => {
      const r = entries[0]?.contentRect;
      if (r) setDims({ w: r.width, h: r.height });
    });
    obs.observe(el);
    setDims({ w: el.clientWidth, h: el.clientHeight });
    return () => obs.disconnect();
  }, []);

  // Bar interval (median delta). The backend now scales bar size to the trade span
  // (15m for recent trades → daily for very old ones), so every entry-matching tolerance
  // is expressed in bar widths rather than a hard-coded 15-minute assumption.
  const intervalMs = (() => {
    if (data.length < 2) return 15 * 60 * 1000;
    const deltas: number[] = [];
    for (let i = 1; i < data.length; i++) {
      const d = new Date(data[i].time).getTime() - new Date(data[i - 1].time).getTime();
      if (d > 0) deltas.push(d);
    }
    if (!deltas.length) return 15 * 60 * 1000;
    deltas.sort((a, b) => a - b);
    return deltas[Math.floor(deltas.length / 2)] || 15 * 60 * 1000;
  })();

  // Find entry candle — three-tier fallback:
  // 1. Nearest bar to the entry timestamp (within ~1.5 bar widths, any granularity)
  // 2. Last isSignalBar candle (when algo detects a signal in the available window)
  // 3. Minimum RSI candle (deepest dip = last-resort proxy when the entry bar isn't present)
  const findEntryInData = (arr: Candle[]): number => {
    if (entryTime != null) {
      const entryMs = new Date(entryTime).getTime();
      let bestIdx = -1;
      let bestDiff = intervalMs * 1.5;
      arr.forEach((c, i) => {
        const diff = Math.abs(new Date(c.time).getTime() - entryMs);
        if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
      });
      if (bestIdx !== -1) return bestIdx;
    }
    // 2. Last isSignalBar candle
    let sigBar = -1;
    arr.forEach((c, i) => { if (c.isSignalBar) sigBar = i; });
    if (sigBar !== -1) return sigBar;
    // 3. Minimum RSI candle (entry candle is outside the current window)
    if (entryTime != null || entryPrice != null) {
      let minRsiIdx = -1;
      let minRsi = Infinity;
      arr.forEach((c, i) => {
        if (c.rsi != null && c.rsi < minRsi) { minRsi = c.rsi; minRsiIdx = i; }
      });
      return minRsiIdx;
    }
    return -1;
  };

  // Anchor window: the backend returns bars from the entry candle forward, so we show the
  // FULL trade (entry → now for active, entry → exit for closed) instead of capping to the
  // most recent 200 bars. A few bars of pre-entry context are kept for orientation.
  let visible: Candle[];
  let activeEntryIdx = -1;
  // Only use timestamp matching for the entry candle anchor. isSignalBar from the API is a
  // live re-computation that may find a DIFFERENT candle than the stored DB signal, so we
  // never use it for entry placement.
  const exactAnchor = (() => {
    if (entryTime == null) return -1;
    const entryMs = new Date(entryTime).getTime();
    let best = -1, bestDiff = intervalMs * 1.5; // within ~one and a half bars, any granularity
    data.forEach((c, i) => {
      const d = Math.abs(new Date(c.time).getTime() - entryMs);
      if (d < bestDiff) { bestDiff = d; best = i; }
    });
    return best;
  })();

  // isDataLag: entry time known but the entry bar isn't in the dataset. The backend now
  // fetches back to the entry, so this is a rare safety fallback only.
  const isDataLag = exactAnchor === -1 && !!entryTime;

  if (exactAnchor !== -1) {
    const start = Math.max(0, exactAnchor - 12);
    visible = data.slice(start);
    activeEntryIdx = findEntryInData(visible);
  } else {
    // No matching entry bar — show the most recent bars at the correct price level.
    // Do NOT mark any candle as entry: the entry candle isn't in the data window.
    visible = data.slice(-80);
    activeEntryIdx = -1;
  }
  // Exit candle: first bar after entry where price actually touched TP (won) or SL (lost).
  // Using price condition so we find the exact candle, not just when the scan ran.
  const exitAnchor = (() => {
    if (activeEntryIdx === -1 || !signalResult) return -1;
    const triggerPrice = signalResult === "won" ? takeProfit : stopLoss;
    if (!triggerPrice) return -1;
    for (let i = activeEntryIdx + 1; i < visible.length; i++) {
      if (signalResult === "won" && visible[i].high >= triggerPrice) return i;
      if (signalResult === "lost" && visible[i].low <= triggerPrice) return i;
    }
    return -1;
  })();

  if (!visible.length) return (
    <div className="w-full h-full flex items-center justify-center text-muted-foreground font-mono text-sm">
      NO_DATA
    </div>
  );

  const pad = { top: 16, right: 64, bottom: 26, left: 8 };
  const chartW = Math.max(100, dims.w - pad.left - pad.right);
  const chartH = Math.max(50, dims.h - pad.top - pad.bottom);

  // Y-axis scale.
  // DATA_LAG: candles are from a different price era than the entry — ignore entry/TP/SL
  //   in the scale so the historical candles fill the chart naturally.
  // EXACT MATCH: focus on the entry→TP zone while still including all candle lows/highs.
  let minP: number, maxP: number;
  if (!isDataLag && entryPrice && takeProfit) {
    const moveSize = takeProfit - entryPrice;
    const candleMax = Math.max(...visible.map(c => c.high));
    const candleMin = Math.min(...visible.map(c => c.low));
    const focusTop = Math.max(takeProfit, candleMax) * 1.012;
    const focusBot = Math.min(entryPrice - moveSize * 1.3, candleMin * 0.99);
    maxP = focusTop;
    minP = focusBot;
  } else {
    // Candle-only scale — no price anchor injection
    const prices: number[] = visible.flatMap(d => [d.high, d.low]);
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const pad5 = (rawMax - rawMin) * 0.05;
    minP = rawMin - pad5;
    maxP = rawMax + pad5;
  }
  const priceRange = maxP - minP || 1;

  const toY = (v: number) => pad.top + chartH - ((v - minP) / priceRange) * chartH;
  const barSpacing = chartW / visible.length;
  const barW = Math.max(1, barSpacing * 0.65);

  // Y-axis ticks
  const tickCount = 5;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => minP + (priceRange / tickCount) * i);

  // X-axis labels — every Nth candle
  const xStep = Math.ceil(visible.length / 8);

  const fmtPrice = (v: number) => {
    if (v >= 1000) return `$${(v / 1000).toFixed(1)}k`;
    if (v >= 100) return `$${v.toFixed(0)}`;
    return `$${v.toFixed(2)}`;
  };

  return (
    <div ref={containerRef} className="w-full h-full">
      <svg width={dims.w} height={dims.h} style={{ display: "block" }}>
        {/* Grid lines */}
        {yTicks.map((tick, i) => (
          <line
            key={i}
            x1={pad.left}
            x2={dims.w - pad.right}
            y1={toY(tick)}
            y2={toY(tick)}
            stroke="var(--color-border)"
            strokeWidth={0.5}
            strokeDasharray="4,4"
          />
        ))}

        {/* Y-axis labels */}
        {yTicks.map((tick, i) => (
          <text
            key={i}
            x={dims.w - pad.right + 6}
            y={toY(tick) + 4}
            fill="var(--color-muted-foreground)"
            fontSize={9}
            fontFamily="JetBrains Mono, monospace"
          >
            {fmtPrice(tick)}
          </text>
        ))}

        {/* Reference lines: TP / Entry / SL — hidden when DATA_LAG (candles are from a
            different price era; overlaying today's entry levels on old candles is misleading) */}
        {!isDataLag && takeProfit && (
          <>
            <line x1={pad.left} x2={dims.w - pad.right} y1={toY(takeProfit)} y2={toY(takeProfit)} stroke="#22c55e" strokeWidth={1} strokeDasharray="5,3" opacity={0.9} />
            <text x={dims.w - pad.right + 6} y={toY(takeProfit) - 3} fill="#22c55e" fontSize={8} fontFamily="monospace">TP</text>
          </>
        )}
        {!isDataLag && entryPrice && (() => {
          const ey = toY(entryPrice);
          const labelW = 88;
          const labelH = 18;
          // Float the label inside the chart, near the left
          const lx = pad.left + 8;
          const ly = ey - labelH - 4;
          return (
            <>
              {/* Wide glow behind the line */}
              <line x1={pad.left} x2={dims.w - pad.right} y1={ey} y2={ey} stroke="rgba(255,255,255,0.18)" strokeWidth={7} />
              {/* Entry line — bright white dashed */}
              <line x1={pad.left} x2={dims.w - pad.right} y1={ey} y2={ey} stroke="rgba(255,255,255,0.95)" strokeWidth={2} strokeDasharray="6,3" />
              {/* ENTRY label pill — floats above the line on the left */}
              <rect x={lx} y={ly} width={labelW} height={labelH} rx={3} fill="rgba(255,255,255,0.95)" />
              <text x={lx + labelW / 2} y={ly + 12} fill="#0f172a" fontSize={9} fontFamily="monospace" textAnchor="middle" fontWeight="bold">
                ▶ ENTRY ${entryPrice.toFixed(2)}
              </text>
              {/* Right-side stub label */}
              <text x={dims.w - pad.right + 5} y={ey - 3} fill="rgba(255,255,255,0.8)" fontSize={8} fontFamily="monospace">ENTRY</text>
            </>
          );
        })()}
        {!isDataLag && stopLoss && (
          <>
            <line x1={pad.left} x2={dims.w - pad.right} y1={toY(stopLoss)} y2={toY(stopLoss)} stroke="#ef4444" strokeWidth={1} strokeDasharray="5,3" opacity={0.9} />
            <text x={dims.w - pad.right + 6} y={toY(stopLoss) + 10} fill="#ef4444" fontSize={8} fontFamily="monospace">SL</text>
          </>
        )}

        {/* Candles */}
        {visible.map((c, i) => {
          const cx = pad.left + i * barSpacing + barSpacing / 2;
          const x = cx - barW / 2;
          const isUp = c.close >= c.open;
          const color = isUp ? "#22c55e" : "#ef4444";
          const bodyTop = toY(Math.max(c.open, c.close));
          const bodyBot = toY(Math.min(c.open, c.close));
          const bodyH = Math.max(1, bodyBot - bodyTop);
          const wickTop = toY(c.high);
          const wickBot = toY(c.low);

          return (
            <g key={i}>
              {/* Wick */}
              <line x1={cx} x2={cx} y1={wickTop} y2={wickBot} stroke={color} strokeWidth={1} />
              {/* Body */}
              <rect
                x={x}
                y={bodyTop}
                width={barW}
                height={bodyH}
                fill={isUp ? color : color}
                fillOpacity={isUp ? 0.9 : 0.75}
              />
              {/* Signal bar highlight */}
              {c.isSignalBar && (
                <rect x={x - 1} y={wickTop - 2} width={barW + 2} height={wickBot - wickTop + 4}
                  fill="hsl(var(--primary))" fillOpacity={0.12} rx={1} />
              )}
              {/* BDT entry candle — always-visible glow + pulsing ring + bold arrow */}
              {i === activeEntryIdx && (() => {
                const glowPad = 5;
                const gx = x - glowPad;
                const gy = pad.top;
                const gw = barW + glowPad * 2;
                const gh = dims.h - pad.top - pad.bottom;
                const tipY = Math.min(dims.h - pad.bottom - 24, wickBot + 6);
                const arrowH = 16;
                const arrowW = 12;
                const labelY = tipY + arrowH + 14;
                return (
                  <g>
                    {/* Always-visible background fill — cyan tinted column */}
                    <rect x={gx} y={gy} width={gw} height={gh} rx={2}
                      fill="hsl(var(--primary))" fillOpacity={0.18} />
                    {/* Pulsing wide outer glow — goes on top */}
                    <rect x={gx - 6} y={gy} width={gw + 12} height={gh} rx={4}
                      fill="hsl(var(--primary))" fillOpacity={0.14}>
                      <animate attributeName="fillOpacity" values="0.14;0.02;0.14" dur="1.8s" repeatCount="indefinite" />
                    </rect>
                    {/* Solid cyan left + right border strokes */}
                    <line x1={gx} y1={gy} x2={gx} y2={gy + gh} stroke="hsl(var(--primary))" strokeWidth={2} opacity={0.9} />
                    <line x1={gx + gw} y1={gy} x2={gx + gw} y2={gy + gh} stroke="hsl(var(--primary))" strokeWidth={2} opacity={0.9} />
                    {/* Bold arrow pointing up from below */}
                    <polygon
                      points={`${cx},${tipY} ${cx - arrowW},${tipY + arrowH} ${cx + arrowW},${tipY + arrowH}`}
                      fill="hsl(var(--primary))" opacity={0.98}
                    />
                    {/* Glow behind arrow */}
                    <polygon
                      points={`${cx},${tipY - 2} ${cx - arrowW - 3},${tipY + arrowH + 2} ${cx + arrowW + 3},${tipY + arrowH + 2}`}
                      fill="hsl(var(--primary))" opacity={0.25}>
                      <animate attributeName="opacity" values="0.25;0.05;0.25" dur="1.8s" repeatCount="indefinite" />
                    </polygon>
                    {/* Solid "BDT ENTRY" pill label */}
                    <rect x={cx - 32} y={labelY} width={64} height={14} rx={3}
                      fill="hsl(var(--primary))" opacity={0.9} />
                    <text x={cx} y={labelY + 10} fill="#000" fontSize={8}
                      fontFamily="monospace" textAnchor="middle" fontWeight="bold">
                      BDT ENTRY
                    </text>
                  </g>
                );
              })()}

              {/* Exit candle — TP HIT (gold) or STOPPED (red) — static, no animation */}
              {i === exitAnchor && (() => {
                const isWon = signalResult === "won";
                const col = isWon ? "#f59e0b" : "#ef4444";
                const glowPad = 5;
                const gx = x - glowPad;
                const gy = pad.top;
                const gw = barW + glowPad * 2;
                const gh = dims.h - pad.top - pad.bottom;
                const labelY = gy + 6;
                return (
                  <g>
                    <rect x={gx} y={gy} width={gw} height={gh} rx={2} fill={col} fillOpacity={0.17} />
                    <line x1={gx} y1={gy} x2={gx} y2={gy + gh} stroke={col} strokeWidth={2} opacity={0.85} />
                    <line x1={gx + gw} y1={gy} x2={gx + gw} y2={gy + gh} stroke={col} strokeWidth={2} opacity={0.85} />
                    <rect x={cx - 30} y={labelY} width={60} height={14} rx={3} fill={col} opacity={0.9} />
                    <text x={cx} y={labelY + 10} fill="#000" fontSize={8}
                      fontFamily="monospace" textAnchor="middle" fontWeight="bold">
                      {isWon ? "✓ TP HIT" : "✗ STOPPED"}
                    </text>
                  </g>
                );
              })()}
            </g>
          );
        })}

        {/* X-axis labels */}
        {visible.map((c, i) => {
          if (i % xStep !== 0) return null;
          const cx = pad.left + i * barSpacing + barSpacing / 2;
          return (
            <text key={`xl-${i}`} x={cx} y={dims.h - 5} fill="var(--color-muted-foreground)"
              fontSize={8} fontFamily="monospace" textAnchor="middle">
              {formatET(c.time, false)}
            </text>
          );
        })}

        {/* DATA_LAG badge — shown when entry candle falls outside the available data window */}
        {isDataLag && (
          <g>
            <rect x={pad.left + 4} y={pad.top + 4} width={190} height={18} rx={3}
              fill="rgba(245,158,11,0.12)" stroke="rgba(245,158,11,0.4)" strokeWidth={0.8} />
            <text x={pad.left + 10} y={pad.top + 15} fill="rgba(245,158,11,0.9)"
              fontSize={8.5} fontFamily="monospace" fontWeight="bold">
              ⏱ ENTRY OUTSIDE CURRENT RANGE
            </text>
          </g>
        )}

        {/* Closed-trade banner — makes clear this is a finished trade, not a live setup,
            so the current "Big Dipper" indicators elsewhere on the page aren't mistaken
            for activity on THIS trade. */}
        {signalResult && (
          <g>
            <rect x={pad.left + 4} y={pad.top + 4} width={signalResult === "won" ? 168 : 150} height={18} rx={3}
              fill={signalResult === "won" ? "rgba(16,185,129,0.14)" : "rgba(239,68,68,0.14)"}
              stroke={signalResult === "won" ? "rgba(16,185,129,0.5)" : "rgba(239,68,68,0.5)"} strokeWidth={0.8} />
            <text x={pad.left + 10} y={pad.top + 15}
              fill={signalResult === "won" ? "rgba(16,185,129,0.95)" : "rgba(239,68,68,0.95)"}
              fontSize={8.5} fontFamily="monospace" fontWeight="bold">
              {signalResult === "won" ? "✓ TRADE CLOSED · TARGET HIT" : "✕ TRADE CLOSED · STOPPED"}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

// ─── Company Info ─────────────────────────────────────────────────────────────

const COMPANY_INFO: Record<string, { sector: string; about: string }> = {
  QQQ:  { sector: "Index ETF", about: "Tracks the Nasdaq-100 — the 100 largest non-financial Nasdaq companies. Heavy on mega-cap tech: Apple, Microsoft, NVIDIA, Amazon, Meta." },
  SPY:  { sector: "Index ETF", about: "Tracks the S&P 500, the 500 largest U.S. companies by market cap. The most widely followed benchmark for U.S. equity performance." },
  IWM:  { sector: "Index ETF", about: "Tracks the Russell 2000 index of small-cap U.S. stocks. Often used as a gauge of domestic economic health and risk appetite." },
  GLD:  { sector: "Commodities ETF", about: "Tracks the price of physical gold. Used as a store of value and inflation hedge. Typically moves inverse to the U.S. dollar in risk-off environments." },
  XLK:  { sector: "Sector ETF · Technology", about: "Technology Select Sector SPDR — benchmark for U.S. tech. Top holdings: Microsoft, Apple, NVIDIA. Moves with rate expectations and AI sentiment." },
  XLB:  { sector: "Sector ETF · Materials", about: "Materials Select Sector SPDR covering chemicals, metals, and packaging companies. Sensitive to global economic growth cycles and commodity prices." },
  XLC:  { sector: "Sector ETF · Comm. Services", about: "Communication Services SPDR covering media, telecom, and internet giants (Meta, Alphabet, Netflix, Disney). Mix of growth and legacy media." },
  XLU:  { sector: "Sector ETF · Utilities", about: "Utilities Select Sector SPDR — electric, gas, and water companies. Defensive, high-dividend sector; tends to rally when interest rates fall." },
  XLV:  { sector: "Sector ETF · Health Care", about: "Health Care Select Sector SPDR covering pharma, biotech, and medical devices. Defensive long-term growth sector insulated from most economic cycles." },
  XLY:  { sector: "Sector ETF · Consumer Disc.", about: "Consumer Discretionary SPDR covering retail, autos, and leisure. Dominated by Amazon and Tesla — highly sensitive to consumer spending trends." },
  AAPL: { sector: "Technology", about: "Apple designs the iPhone, Mac, iPad, AirPods, and Apple Watch, plus a growing services business (App Store, Apple Music, iCloud). One of the most profitable companies ever built." },
  MSFT: { sector: "Technology", about: "Microsoft makes Windows, Office 365, Azure cloud, and owns LinkedIn and Activision Blizzard. Azure is its fastest-growing segment, competing directly with AWS for AI workloads." },
  GOOG: { sector: "Communication Services", about: "Alphabet dominates online search (Google) and digital advertising. Also runs YouTube, Google Cloud, and Waymo autonomous vehicles." },
  AMZN: { sector: "Consumer Disc. / Cloud", about: "Amazon is the world's largest e-commerce retailer and cloud computing platform (AWS). AWS generates the bulk of Amazon's profits despite being a fraction of its revenue." },
  META: { sector: "Communication Services", about: "Meta owns Facebook, Instagram, and WhatsApp, reaching over 3 billion daily users. Revenue is almost entirely digital advertising — the #2 ad platform behind Google." },
  NVDA: { sector: "Technology · Semiconductors", about: "NVIDIA makes the GPUs that power AI training and inference. Its H100/B200 chips are the gold standard for large model training — demand far outstrips supply." },
  AMD:  { sector: "Technology · Semiconductors", about: "Advanced Micro Devices makes CPUs (Ryzen, EPYC) and GPUs (Radeon, Instinct MI300). A direct NVIDIA competitor in the AI chip market and Intel rival in data center CPUs." },
  INTC: { sector: "Technology · Semiconductors", about: "Intel is the largest legacy chipmaker for PCs and servers. Betting heavily on its own foundry (Intel Foundry Services) to compete with TSMC and regain manufacturing leadership." },
  ARM:  { sector: "Technology · Semiconductors", about: "Arm Holdings designs the CPU architecture used in virtually every smartphone (iPhone, Android) and increasingly in AI servers, data centers, and automotive chips." },
  MU:   { sector: "Technology · Semiconductors", about: "Micron makes DRAM and NAND flash memory for servers, PCs, and mobile devices. A key AI infrastructure beneficiary — HBM (High Bandwidth Memory) demand is surging alongside NVIDIA GPUs." },
  SMCI: { sector: "Technology · AI Infrastructure", about: "Super Micro Computer builds high-density server systems optimized for AI and GPU workloads. A direct-play on hyperscaler data center expansion — ships servers loaded with NVIDIA chips." },
  PLTR: { sector: "Technology · AI / Analytics", about: "Palantir builds AI-powered data platforms for government intelligence agencies and large enterprises. AIP (AI Platform) is driving rapid commercial growth alongside its legacy government contracts." },
  CRWD: { sector: "Technology · Cybersecurity", about: "CrowdStrike makes cloud-native endpoint security software (Falcon). One of the fastest-growing cybersecurity companies with dominant market share in endpoint detection and response." },
  CRM:  { sector: "Technology · Software", about: "Salesforce is the world's #1 CRM platform used by sales, marketing, and service teams globally. Also owns Slack and Tableau — expanding aggressively into AI agents (Agentforce)." },
  DDOG: { sector: "Technology · Cloud Monitoring", about: "Datadog provides cloud observability, monitoring, and security tools for DevOps and engineering teams. Every cloud deployment needs monitoring — Datadog grows directly with cloud adoption." },
  SNOW: { sector: "Technology · Cloud Data", about: "Snowflake is a cloud data warehouse allowing enterprises to store and analyze massive datasets across clouds. Consumption-based pricing grows alongside enterprise AI and data demand." },
  ZM:   { sector: "Technology · Software", about: "Zoom became the household name for video conferencing during COVID and is now expanding into enterprise phone systems, AI-assisted meetings, and team collaboration tools." },
  SHOP: { sector: "Technology · E-Commerce", about: "Shopify powers the e-commerce operations of over 2 million merchants worldwide, from indie brands to enterprise. Expanding into payments, logistics, and B2B commerce." },
  JPM:  { sector: "Financials · Banking", about: "JPMorgan Chase is the largest U.S. bank by assets. Revenue comes from investment banking, consumer lending, wealth management, credit cards, and trading operations." },
  V:    { sector: "Financials · Payments", about: "Visa operates the world's largest payment network. It doesn't lend money — it earns fees on every transaction processed globally, making it highly profitable and capital-light." },
  PGR:  { sector: "Financials · Insurance", about: "Progressive is a leading U.S. auto insurer known for data-driven underwriting via its Snapshot telematics program. Consistently gains market share with disciplined pricing and digital distribution." },
  SQ:   { sector: "Financials · Fintech", about: "Block (Square) provides payment hardware and software for small businesses and financial services for consumers (Cash App). Also holds a significant Bitcoin treasury." },
  SOFI: { sector: "Financials · Fintech", about: "SoFi is a digital bank offering student loan refinancing, personal loans, investing, and banking accounts. One of the few fintechs with a full banking charter." },
  HOOD: { sector: "Financials · Fintech", about: "Robinhood popularized commission-free stock and crypto trading for retail investors. Earns through payment for order flow, Gold subscriptions, and its expanding crypto exchange." },
  COIN: { sector: "Financials · Crypto", about: "Coinbase is the largest regulated U.S. crypto exchange for retail and institutional users. Revenue swings dramatically with crypto trading volume — a direct Bitcoin/Ethereum sentiment proxy." },
  MSTR: { sector: "Technology · Bitcoin Treasury", about: "MicroStrategy (now 'Strategy') holds over 500,000 Bitcoin — the largest corporate Bitcoin holder on the planet. The stock effectively trades as a leveraged Bitcoin proxy." },
  WMT:  { sector: "Consumer Staples", about: "Walmart is the world's largest retailer by revenue with massive grocery, pharmacy, and e-commerce operations. Also growing rapidly in advertising (Walmart Connect) and fintech services." },
  COST: { sector: "Consumer Staples", about: "Costco runs membership-based warehouse clubs with legendary customer loyalty. It sells everything in bulk at near-cost prices — membership fees drive most of its profit." },
  KO:   { sector: "Consumer Staples", about: "Coca-Cola is the world's most recognized beverage brand selling in 200+ countries. A classic defensive stock with reliable dividends, strong pricing power, and an unmatched distribution network." },
  BABA: { sector: "Consumer Disc. · China Tech", about: "Alibaba is China's largest e-commerce and cloud company (Taobao, Tmall, Alibaba Cloud). Regulatory pressure from Beijing and U.S.-China trade tensions create ongoing geopolitical risk." },
  LLY:  { sector: "Health Care · Pharma", about: "Eli Lilly makes Mounjaro/Zepbound (GLP-1 weight-loss drugs) and Alzheimer's treatment Kisunla. At the center of the obesity drug revolution — one of the biggest pharmaceutical themes in decades." },
  TSLA: { sector: "Consumer Disc. · EV / Tech", about: "Tesla makes EVs (Model 3/Y/S/X/Cybertruck), home energy storage, and solar. Also sells Full Self-Driving software and is developing the Optimus humanoid robot. Elon Musk's flagship company." },
  RIVN: { sector: "Consumer Disc. · EV", about: "Rivian makes the R1T electric pickup and R1S SUV, plus electric delivery vans for Amazon. Still in early production ramp — losing money per vehicle but growing delivery volumes." },
  NFLX: { sector: "Communication Services", about: "Netflix is the world's largest streaming service with 300M+ paid subscribers. Growing into ad-supported tiers, live sports, and gaming to sustain revenue growth post-password-sharing crackdown." },
  RBLX: { sector: "Communication Services · Gaming", about: "Roblox is a user-generated gaming and social platform used by 80M+ daily active users, primarily children. Independent developers build the games; Roblox takes a cut of in-game purchases." },
  ROKU: { sector: "Communication Services · Streaming", about: "Roku makes streaming devices and a smart TV OS used by 90M+ active accounts. Revenue comes from advertising on The Roku Channel and platform fees from streaming apps like Netflix." },
  UBER: { sector: "Technology · Mobility", about: "Uber operates ridesharing and food delivery (Uber Eats) in 70+ countries. Now profitable and partnering with autonomous vehicle companies (Waymo, Cruise) to add robotaxi capacity." },
  MARA: { sector: "Technology · Bitcoin Mining", about: "Marathon Digital is one of the largest Bitcoin miners in North America. Revenue and stock price move directly with Bitcoin's price, mining difficulty, and energy costs." },
  ASTS: { sector: "Space Technology", about: "AST SpaceMobile is building the world's first space-based broadband cellular network. Its BlueBird satellites connect directly to standard smartphones — no special hardware required — aiming to eliminate dead zones globally." },
  RKLB: { sector: "Space Technology", about: "Rocket Lab is a commercial launch company (Electron rocket) expanding into medium-lift (Neutron) and spacecraft manufacturing. One of the few pure-play commercial space stocks with real launch revenue." },
  LUNR: { sector: "Space Technology", about: "Intuitive Machines builds lunar landers and provides space infrastructure services including navigation and communication systems on the Moon. NASA's primary commercial partner for lunar surface operations." },
  RDW:  { sector: "Space Technology", about: "Redwire designs and manufactures space hardware — solar arrays, deployable structures, and in-space manufacturing platforms. Supplies components to NASA programs, commercial satellites, and the ISS." },
  KTOS: { sector: "Defense & Aerospace", about: "Kratos Defense makes unmanned aerial systems (combat drones), space propulsion, satellite electronics, and microwave systems for the U.S. military. A leading small-drone and hypersonic test-range supplier." },
  MNTS: { sector: "Space Technology", about: "Momentus provides in-space transportation, moving satellites from their launch orbit to their final operational destination using its Vigoride water plasma propulsion system." },
  LMT:  { sector: "Defense & Aerospace", about: "Lockheed Martin is the world's largest defense contractor — maker of the F-35 fighter jet, Aegis missile defense, Sikorsky helicopters, and major space systems. 70%+ of revenue from the U.S. government." },
  NOC:  { sector: "Defense & Aerospace", about: "Northrop Grumman makes the B-21 Raider stealth bomber, the Sentinel ICBM, and advanced space and cybersecurity systems for the U.S. military and intelligence community." },
};

// ─── Sprint Play ──────────────────────────────────────────────────────────────

const SPRINT_VOL: Record<string, number> = {
  SPY:0.15, QQQ:0.18, IWM:0.20, GLD:0.16, DIA:0.15,
  AAPL:0.28, MSFT:0.28, GOOG:0.30, AMZN:0.32, META:0.35,
  NVDA:0.50, AMD:0.55, TSLA:0.65, PLTR:0.60, ARM:0.55,
  INTC:0.40, BABA:0.40, NFLX:0.38, CRM:0.35, CRWD:0.45, UBER:0.40,
  SHOP:0.45, DDOG:0.50, SNOW:0.55, SMCI:0.70,
  COIN:0.80, MSTR:0.90, HOOD:0.75, SQ:0.60,
  RBLX:0.65, SOFI:0.70, RIVN:0.80, MARA:0.95, ROKU:0.70,
  RKLB:0.70, ASTS:0.80,
};

function sprintNormCDF(x: number): number {
  const a = [0.254829592, -0.284496736, 1.421413741, -1.453152027, 1.061405429];
  const s = x < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  return 0.5 * (1 + s * (1 - (((((a[4]*t+a[3])*t+a[2])*t+a[1])*t+a[0])*t) * Math.exp(-(x*x)/2)));
}

function sprintBS(S: number, K: number, T: number, sigma: number): number {
  if (S <= 0 || K <= 0 || T <= 0 || sigma <= 0) return 0;
  const sqT = Math.sqrt(T), r = 0.045;
  const d1 = (Math.log(S/K) + (r + 0.5*sigma*sigma)*T) / (sigma*sqT);
  const d2 = d1 - sigma*sqT;
  return Math.max(0, S*sprintNormCDF(d1) - K*Math.exp(-r*T)*sprintNormCDF(d2));
}

function sprintStrike(price: number): number {
  if (price < 10)  return Math.round(price * 2) / 2;
  if (price < 50)  return Math.round(price);
  if (price < 100) return Math.round(price / 2.5) * 2.5;
  if (price < 500) return Math.round(price / 5) * 5;
  return Math.round(price / 10) * 10;
}

// US market holidays that land on Fridays (or Thursday before a closed Friday).
// When a Friday is in this set, weekly options expire on Thursday instead.
const MARKET_HOLIDAY_FRIDAYS = new Set([
  "2025-07-04", // Independence Day
  "2026-04-03", // Good Friday
  "2026-07-03", // Independence Day observed
  "2026-12-25", // Christmas
  "2027-01-01", // New Year's Day
  "2027-04-02", // Good Friday 2027
  "2027-07-02", // Independence Day observed (July 4 is Sunday)
  "2027-12-24", // Christmas observed (Dec 25 is Saturday)
]);

function nextSprintExpiry(minDTE = 3): Date {
  const now = new Date();
  const d = new Date(now);
  d.setHours(12, 0, 0, 0); // noon to dodge DST edge cases
  d.setDate(d.getDate() + 1);

  for (let i = 0; i < 30; i++) {
    const dow = d.getDay();
    const iso = d.toISOString().slice(0, 10);
    const dte = Math.floor((d.getTime() - now.getTime()) / 86400000);

    if (dte >= minDTE) {
      // Valid Friday that is not a market holiday
      if (dow === 5 && !MARKET_HOLIDAY_FRIDAYS.has(iso)) return new Date(d);

      // Thursday where the next day (Friday) is a market holiday →
      // options expire on Thursday that week instead
      if (dow === 4) {
        const fri = new Date(d);
        fri.setDate(d.getDate() + 1);
        if (MARKET_HOLIDAY_FRIDAYS.has(fri.toISOString().slice(0, 10))) return new Date(d);
      }
    }

    d.setDate(d.getDate() + 1);
  }

  // Safety fallback
  return new Date(now.getTime() + 7 * 86400000);
}

interface SprintData {
  contract: string;
  strike: number;
  dte: number;
  entryPrice: number;
  currentPrice: number | null;
  gainPct: number | null;
  cutAt: number;
  isCut: boolean;
  isExpired: boolean;
}

function calcSprint(symbol: string, stockEntry: number, stockNow: number | null): SprintData | null {
  const expiry = nextSprintExpiry(3);
  const dte = Math.max(0, Math.floor((expiry.getTime() - Date.now()) / 86400000));
  const T = Math.max(0.001, dte / 365.25);
  const K = sprintStrike(stockEntry);
  const sigma = SPRINT_VOL[symbol] ?? 0.45;
  const entryPrice = sprintBS(stockEntry, K, T, sigma);
  if (entryPrice < 0.05) return null;
  const currentPrice = stockNow != null ? sprintBS(stockNow, K, T, sigma) : null;
  const gainPct = currentPrice != null ? ((currentPrice - entryPrice) / entryPrice) * 100 : null;
  const cutAt = parseFloat((entryPrice * 0.5).toFixed(2));
  const isCut = currentPrice != null && currentPrice < cutAt;
  const isExpired = dte <= 0;
  const expiryStr = expiry.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
  const strikeStr = K >= 1000 ? `$${(K/1000).toFixed(1)}k` : `$${K % 1 === 0 ? K : K.toFixed(2)}`;
  return {
    contract: `${symbol} ${strikeStr} CALL (${expiryStr})`,
    strike: K, dte,
    entryPrice: parseFloat(entryPrice.toFixed(2)),
    currentPrice: currentPrice != null ? parseFloat(currentPrice.toFixed(2)) : null,
    gainPct: gainPct != null ? parseFloat(gainPct.toFixed(1)) : null,
    cutAt, isCut, isExpired,
  };
}

function SprintPlaySection({ symbol, stockEntry, stockNow }: {
  symbol: string; stockEntry: number; stockNow: number | null;
}) {
  const sprint = calcSprint(symbol, stockEntry, stockNow);
  if (!sprint) return null;
  const gainColor = sprint.gainPct == null ? "" : sprint.gainPct >= 0 ? "text-green-400" : "text-red-400";
  const isClosed = sprint.isExpired || sprint.isCut;

  return (
    <div className="rounded-xl border border-orange-500/40 bg-gradient-to-br from-orange-950/30 to-red-950/20 shadow-[0_0_24px_rgba(249,115,22,0.08)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500/20 border border-orange-500/30">
            <Zap className="w-3.5 h-3.5 text-orange-400" />
          </div>
          <div>
            <div className="font-mono font-black text-sm tracking-widest text-orange-400">BDT BLITZ</div>
            <div className="font-mono text-[10px] text-orange-400/50 tracking-widest">AGGRESSIVE OPTIONS PLAY</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isClosed ? (
            <span className="font-mono text-[10px] font-bold text-red-400 bg-red-500/10 border border-red-500/20 rounded-full px-2.5 py-0.5">
              {sprint.isExpired ? "EXPIRED" : "CUT"}
            </span>
          ) : (
            <span className="font-mono text-[10px] font-bold text-orange-300 bg-orange-500/10 border border-orange-500/20 rounded-full px-2.5 py-0.5">
              {sprint.dte} DTE
            </span>
          )}
        </div>
      </div>

      <div className="px-4 pb-4 space-y-3">
        {/* Contract name */}
        <div className="font-mono text-xs font-bold text-foreground/80 tracking-wide">{sprint.contract}</div>
        <div className="font-mono text-[10px] text-orange-400/70 leading-relaxed">
          Separate short-dated weekly contract — a faster, higher-risk play. Not the
          Standard monthly call shown above.
        </div>

        {isClosed ? (
          <div className="rounded-lg border border-red-500/30 bg-red-950/30 px-3 py-3 font-mono space-y-1">
            <div className="text-xs font-bold text-red-400 tracking-widest">
              {sprint.isExpired ? "BLITZ EXPIRED · 0 DTE" : "BLITZ CUT · −50% HIT"}
            </div>
            <div className="text-[11px] text-muted-foreground leading-relaxed">
              {sprint.isExpired
                ? "This short-dated option has expired. The underlying BDT stock setup remains active."
                : `Option dropped below the $${sprint.cutAt} cut level. Exit to protect capital — the stock trade is still active.`}
            </div>
          </div>
        ) : (
          <>
            {/* Price grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-black/20 rounded-lg p-3 border border-white/5">
                <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-1">ENTRY ~</div>
                <div className="font-mono text-xl font-black">${sprint.entryPrice.toFixed(2)}</div>
              </div>
              <div className="bg-orange-500/10 rounded-lg p-3 border border-orange-500/20">
                <div className="text-[10px] font-mono text-orange-400/60 tracking-widest mb-1">NOW ~</div>
                <div className={cn("font-mono text-xl font-black", sprint.currentPrice != null ? gainColor : "text-muted-foreground")}>
                  {sprint.currentPrice != null ? `$${sprint.currentPrice.toFixed(2)}` : "—"}
                </div>
              </div>
              <div className={cn("rounded-lg p-3 border",
                sprint.gainPct == null ? "bg-black/20 border-white/5"
                : sprint.gainPct >= 0 ? "bg-green-500/10 border-green-500/20"
                : "bg-red-500/10 border-red-500/20"
              )}>
                <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-1">P&L ~</div>
                <div className={cn("font-mono text-xl font-black", gainColor)}>
                  {sprint.gainPct != null ? `${sprint.gainPct >= 0 ? "+" : ""}${sprint.gainPct.toFixed(1)}%` : "—"}
                </div>
              </div>
            </div>

            {/* Risk strip */}
            <div className="flex items-center justify-between rounded-lg bg-black/20 border border-white/5 px-3 py-2">
              <span className="font-mono text-[11px] text-red-400/70">Cut loss if ≤ ${sprint.cutAt} <span className="text-muted-foreground/40">(−50% of entry)</span></span>
              <span className="font-mono text-[11px] text-orange-400/70 font-bold">{sprint.dte} day{sprint.dte !== 1 ? "s" : ""} left</span>
            </div>
          </>
        )}

        {/* Disclaimer */}
        <div className="font-mono text-[10px] text-muted-foreground/30 leading-relaxed">
          High risk · Short-dated call · Black-Scholes estimated · For aggressive setups only
        </div>
      </div>
    </div>
  );
}

// ─── Option Signal Card ──────────────────────────────────────────────────────

const SPREAD_CONFIG: Record<NonNullable<SpreadQuality>, { label: string; color: string; border: string; bg: string }> = {
  tight:       { label: "TIGHT SPREAD",   color: "text-green-400",  border: "border-green-500/30", bg: "bg-green-500/5" },
  normal:      { label: "NORMAL SPREAD",  color: "text-blue-400",   border: "border-blue-500/30",  bg: "bg-blue-500/5" },
  wide:        { label: "WIDE SPREAD",    color: "text-orange-400", border: "border-orange-500/40",bg: "bg-orange-500/8" },
  extreme:     { label: "EXTREME SPREAD", color: "text-red-400",    border: "border-red-500/40",   bg: "bg-red-500/8" },
  unavailable: { label: "SPREAD N/A",     color: "text-muted-foreground", border: "border-border", bg: "" },
};

function OptionSignalCard({ opt, symbol, stockEntry, stockNow }: {
  opt: OptionSignal;
  symbol: string;
  stockEntry: number;
  stockNow: number | null;
}) {
  const isPolygon = opt.dataSource === "polygon";
  const isYahoo = opt.dataSource === "yahoo";
  const isReal = isPolygon || isYahoo;
  const hasEntry = opt.optionEntryPrice != null && opt.optionEntryPrice > 0;
  const hasNow = opt.estimatedCurrentPrice != null && opt.estimatedCurrentPrice > 0;
  const hasAnyPrice = hasEntry || hasNow;
  const isUnavailable = opt.dataSource === "unavailable" || !hasAnyPrice;
  const sq: NonNullable<SpreadQuality> = opt.spreadQuality ?? "unavailable";
  const spreadCfg = SPREAD_CONFIG[sq];
  const isExtremeSpread = sq === "extreme";
  const isWideOrWorse = sq === "wide" || sq === "extreme";

  return (
    <Card className={cn("border-amber-500/30 bg-amber-500/5", isExtremeSpread && "border-red-500/30 bg-red-500/5")}>
      <CardHeader className="py-3 px-4 border-b border-amber-500/20">
        <CardTitle className="text-sm font-mono text-amber-400 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> BDT_OPTION
          </span>
          <span className={cn(
            "text-[10px] px-2 py-0.5 rounded border font-mono",
            isReal
              ? "border-green-500/40 text-green-400 bg-green-950/30"
              : "border-muted text-muted-foreground"
          )}>
            {isPolygon ? "LIVE DATA" : isYahoo ? "LIVE · YF" : "PRICE N/A"}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        {/* Contract name */}
        <div className="font-mono text-sm font-bold text-foreground leading-tight">
          {opt.contract}
        </div>

        {/* Spread quality banner — always shown */}
        <div className={cn(
          "flex items-center justify-between rounded px-2.5 py-1.5 border text-[10px] font-mono",
          spreadCfg.border,
          sq !== "unavailable" ? spreadCfg.bg : "bg-muted/10"
        )}>
          <span className={cn("font-bold tracking-widest", spreadCfg.color)}>
            {isExtremeSpread ? "⚠ " : ""}
            {spreadCfg.label}
            {opt.spreadPct != null ? ` · ${opt.spreadPct.toFixed(1)}%` : ""}
          </span>
          {opt.bid != null && opt.ask != null ? (
            <span className="text-muted-foreground">
              bid ${opt.bid.toFixed(2)} / ask ${opt.ask.toFixed(2)}
            </span>
          ) : (
            <span className="text-muted-foreground/60">
              {opt.openInterest != null ? `OI ${opt.openInterest.toLocaleString()}` : ""}
              {opt.openInterest != null && opt.dayVolume != null ? " · " : ""}
              {opt.dayVolume != null ? `vol ${opt.dayVolume.toLocaleString()}` : ""}
              {opt.openInterest == null && opt.dayVolume == null ? "live quote N/A" : ""}
            </span>
          )}
        </div>

        {/* DATA PENDING: 9:30–9:44 ET window — Polygon hasn't refreshed yet */}
        {opt.dataPending && (
          <div className="rounded border border-amber-500/30 bg-amber-950/20 p-4 space-y-1.5 text-center">
            <div className="text-[11px] font-mono font-bold text-amber-400 tracking-widest">⏳ OPTION PRICE PENDING</div>
            <div className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Market just opened — 15-min delayed data not yet available.
              <br />Check back after <span className="text-amber-300 font-bold">9:45 AM ET</span> for live option prices.
            </div>
          </div>
        )}

        {/* EXTREME SPREAD: use limit orders warning */}
        {!opt.dataPending && isExtremeSpread && (
          <div className="rounded border border-red-500/30 bg-red-950/20 p-3 space-y-1">
            <div className="text-[10px] font-mono font-bold text-red-400 tracking-widest">⚠ WIDE SPREAD — USE LIMIT ORDERS</div>
            <div className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Spread is unusually wide. Always enter at the <span className="text-primary font-bold">mid-price</span> with a limit order — never a market order.
              The <span className="text-primary font-bold">stock setup</span> is also available if you prefer no spread risk.
            </div>
          </div>
        )}

        {/* REAL PRICE NOT AVAILABLE — we never show a Black-Scholes estimate for a live trade */}
        {!opt.dataPending && !hasAnyPrice && (
          <div className="rounded border border-muted bg-muted/10 p-4 space-y-1.5 text-center">
            <div className="text-[11px] font-mono font-bold text-muted-foreground tracking-widest">OPTION PRICE NOT AVAILABLE</div>
            <div className="text-[10px] font-mono text-muted-foreground/70 leading-relaxed">
              No live market price for this contract right now. We only ever show the
              real Polygon price, never an estimate. Check back shortly.
            </div>
          </div>
        )}

        {/* 3-column price ladder: ENTRY | NOW | AT TP */}
        {!opt.dataPending && hasAnyPrice && (() => {
          const current = hasNow ? opt.estimatedCurrentPrice! : null;
          const entry = hasEntry ? opt.optionEntryPrice! : null;
          const pnlPct = entry != null && current != null ? ((current - entry) / entry) * 100 : null;
          const isUp = pnlPct != null && pnlPct >= 0;
          const atTpPct = opt.estimatedGainPct ?? null;

          return (
            <div className={cn("grid grid-cols-3 gap-2", isExtremeSpread && "opacity-50")}>
              {/* ENTRY */}
              <div className="bg-muted/20 rounded-lg p-2.5 border border-border/40 flex flex-col gap-1">
                <div className="text-[9px] font-mono text-muted-foreground tracking-widest">ENTRY</div>
                <div className="font-mono text-lg font-bold text-foreground">
                  {entry != null ? `$${entry.toFixed(2)}` : "N/A"}
                </div>
                <div className="text-[9px] font-mono text-muted-foreground/50 mt-auto">
                  {entry != null ? "when signal fired" : "price not available"}
                </div>
              </div>

              {/* NOW */}
              <div className="bg-amber-500/10 rounded-lg p-2.5 border border-amber-500/30 flex flex-col gap-1">
                <div className="text-[9px] font-mono text-amber-400/70 tracking-widest">NOW</div>
                <div className="font-mono text-lg font-bold text-amber-300">
                  {current != null ? `$${current.toFixed(2)}` : "N/A"}
                </div>
                <div className={cn(
                  "text-[10px] font-mono font-bold mt-auto",
                  pnlPct == null ? "text-muted-foreground/50" :
                  isUp ? "text-green-400" : "text-red-400"
                )}>
                  {pnlPct == null ? "P&L: —" : `${isUp ? "+" : ""}${pnlPct.toFixed(1)}%`}
                </div>
              </div>

              {/* AT TP */}
              <div className="bg-green-500/5 rounded-lg p-2.5 border border-green-500/20 flex flex-col gap-1">
                <div className="text-[9px] font-mono text-green-400/60 tracking-widest">AT TP</div>
                <div className="font-mono text-lg font-bold text-green-400">
                  {atTpPct != null && atTpPct > 0
                    ? `~+${atTpPct.toFixed(1)}%`
                    : "—"}
                </div>
                <div className="text-[9px] font-mono text-muted-foreground/50 mt-auto">
                  if stock hits TP
                </div>
              </div>
            </div>
          );
        })()}

        {/* Meta row: strike, expiry, cut point */}
        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-amber-500/10">
          <div>
            <div className="text-[9px] font-mono text-muted-foreground">STRIKE</div>
            <div className="font-mono text-xs font-bold">${opt.strike}</div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-muted-foreground">EXPIRY</div>
            <div className="font-mono text-xs font-bold">{opt.expiry}</div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-red-400/60">CUT IF</div>
            <div className="font-mono text-xs font-bold text-red-400/80">
              {opt.optionEntryPrice
                ? `≤$${(opt.optionEntryPrice * 0.5).toFixed(2)}`
                : "−50%"}
            </div>
          </div>
        </div>

        {/* Wide spread warning in meta footer */}
        {isWideOrWorse && !isExtremeSpread && (
          <div className="text-[9px] font-mono text-orange-400/70 leading-relaxed">
            ⚠ Wide spread — use limit orders at the mid-price. Avoid market orders.
          </div>
        )}

        <div className="text-[9px] font-mono text-muted-foreground/40">
          {isPolygon
            ? "ATM CALL · Options Starter · 15-min delayed · 25–65 DTE"
            : isYahoo
              ? "ATM CALL · Yahoo Finance live chain · 25–65 DTE"
              : "ATM CALL · real options price not available"}
        </div>

        <SprintPlaySection symbol={symbol} stockEntry={stockEntry} stockNow={stockNow} />
      </CardContent>
    </Card>
  );
}

// ─── Company Info Toggle ──────────────────────────────────────────────────────

function CompanyInfoToggle({ symbol }: { symbol: string }) {
  const [open, setOpen] = useState(false);
  const info = COMPANY_INFO[symbol];
  if (!info) return null;

  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground/60 hover:text-muted-foreground transition-colors"
      >
        <ChevronDown className={cn("w-3 h-3 transition-transform", open && "rotate-180")} />
        ABOUT THIS COMPANY
      </button>
      {open && (
        <div className="mt-2 max-w-sm space-y-1.5">
          <span className="inline-block text-[9px] font-mono font-bold px-2 py-0.5 rounded border border-primary/30 text-primary/70 bg-primary/5 tracking-widest">
            {info.sector}
          </span>
          <p className="text-xs font-mono text-muted-foreground leading-relaxed">
            {info.about}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function TickerDetail() {
  const { symbol } = useParams();
  const safeSymbol = symbol || "";

  const { data: ticker, isLoading: loadingTicker } = useGetTickerDetail(safeSymbol, {
    query: { enabled: !!safeSymbol, queryKey: getGetTickerDetailQueryKey(safeSymbol) }
  });

  const { data: candles, isLoading: loadingCandles } = useGetTickerCandles(safeSymbol, {
    query: { enabled: !!safeSymbol, queryKey: getGetTickerCandlesQueryKey(safeSymbol) }
  });

  const isVip = useIsVip();
  const { user } = useAuth();
  const isAdmin = user?.email === ADMIN_EMAIL;
  // 2-year gets 3 unlocks/day, free gets 1
  const dailyLimit = user?.tier === "standard" ? 3 : 1;
  const { isUnlocked, claimUnlock, canUnlockMore, unlocksLeft, unlocksUsed, limit: unlockLimit } = useDailyUnlock(dailyLimit);
  const todayUnlocked = !!safeSymbol && isUnlocked(safeSymbol);
  const qc = useQueryClient();

  const deleteSignal = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch(`/api/admin/signals/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: adminHeader(),
      });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: getGetTickerDetailQueryKey(safeSymbol) }); },
  });

  const { data: aiInsight } = useGetAiInsight(safeSymbol, {
    query: { enabled: !!safeSymbol && ticker?.signalStatus === "active" && isVip, queryKey: getGetAiInsightQueryKey(safeSymbol) }
  });

  const [showAllHistory, setShowAllHistory] = useState(false);

  // Trim the RSI warm-up period (first N bars are filled with 50 as a default — not real values)
  const rsiPeriod = ticker?.config.rsiPeriod ?? 14;
  const rsiData = (candles?.slice(rsiPeriod) ?? []).map(c => ({
    time: formatET(c.time, false),
    rsi: c.rsi,
    dip: rsiToDip(c.rsi),
  }));

  // Active signal record from DB (live only — backtest signals are never active)
  const activeSignalRecord = ticker?.recentSignals?.find(s => s.status === "active" && s.source !== "backtest");
  const isPrime = activeSignalRecord?.rsiAtEntry != null && ticker?.config.oversoldLevel != null
    && activeSignalRecord.rsiAtEntry <= (ticker.config.oversoldLevel - 5);
  // Most recent completed LIVE trade on record.
  const completedSignal = ticker?.recentSignals?.find(s => (s.status === "won" || s.status === "lost") && s.source !== "backtest") ?? null;
  // The signal the chart is built around — mirrors the backend candle anchor EXACTLY
  // (active live trade, else most recent completed live trade) so the entry candle the
  // server fetched is always the one the chart marks.
  const chartSignal = activeSignalRecord ?? completedSignal;

  // The chart's bar size scales with the trade span (15m → 30m → 1h → daily). Derive a
  // human label from the actual spacing between candles so the header stays accurate.
  const barTimeframeLabel = (() => {
    if (!candles || candles.length < 2) return "PRICE ACTION";
    const deltas: number[] = [];
    for (let i = 1; i < candles.length; i++) {
      const d = new Date(candles[i].time).getTime() - new Date(candles[i - 1].time).getTime();
      if (d > 0) deltas.push(d);
    }
    if (!deltas.length) return "PRICE ACTION";
    deltas.sort((a, b) => a - b);
    const mins = Math.round((deltas[Math.floor(deltas.length / 2)] || 0) / 60000);
    if (mins >= 1440) return "DAILY BARS";
    if (mins >= 60) return `${Math.round(mins / 60)} HOUR BARS`;
    return `${mins} MIN BARS`;
  })();

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <Link href="/tickers" className="text-muted-foreground hover:text-foreground font-mono text-sm flex items-center w-fit transition-colors">
        <ChevronLeft className="w-4 h-4 mr-1" /> BACK_TO_WATCHLIST
      </Link>

      {loadingTicker || !ticker ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <div className="flex flex-col md:flex-row justify-between md:items-end gap-4 border-b border-border pb-6">
          {/* Left: symbol + name + company info toggle */}
          <div>
            <div className="flex items-center gap-4 mb-2">
              <h1 className="text-4xl font-mono font-bold tracking-tighter">{ticker.symbol}</h1>
              <TierBadge tier={ticker.tier} tierName={ticker.tierName} />
              <StatusIndicator status={ticker.signalStatus} />
            </div>
            <p className="text-muted-foreground font-mono">{ticker.name}</p>
            <CompanyInfoToggle symbol={ticker.symbol} />
          </div>

          {/* Right: stats */}
          {(() => {
            const isActive = ticker.signalStatus === "active";
            const tradeGain = isActive && ticker.entryPrice && ticker.lastPrice
              ? ((ticker.lastPrice - ticker.entryPrice) / ticker.entryPrice) * 100
              : null;
            return (
              <div className={cn(
                "grid gap-6 text-right",
                isActive ? "grid-cols-2 md:grid-cols-5" : "grid-cols-2 md:grid-cols-4"
              )}>
                <div>
                  <div className="text-xs font-mono text-muted-foreground flex items-center justify-end gap-1.5">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                    LAST_PRICE
                  </div>
                  <div className="text-4xl font-mono font-black text-primary tracking-tighter">{formatPrice(ticker.lastPrice)}</div>
                </div>
                {isActive && tradeGain != null && (
                  <div>
                    <div className="text-xs font-mono text-muted-foreground">TRADE_GAIN</div>
                    <div className={cn("text-xl font-mono font-black", tradeGain >= 0 ? "text-green-400" : "text-red-400")}>
                      {tradeGain >= 0 ? "+" : ""}{tradeGain.toFixed(2)}%
                    </div>
                    <div className="text-[9px] font-mono text-muted-foreground/50">from entry</div>
                  </div>
                )}
                <div>
                  <div className="text-xs font-mono text-muted-foreground">DAY_CHANGE</div>
                  <div className={cn("text-xl font-mono font-bold", ticker.changePercent >= 0 ? "text-green-500" : "text-destructive")}>
                    {formatPercent(ticker.changePercent)}
                  </div>
                  <div className="text-[9px] font-mono text-muted-foreground/50">vs prior close</div>
                </div>
                <div>
                  <div className="text-xs font-mono text-muted-foreground">THE DIP</div>
                  <div className={cn("text-xl font-mono font-bold", dipLabelForRsi(ticker.rsi).color)}>
                    {dipLabelForRsi(ticker.rsi).label}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-mono text-muted-foreground">WIN_RATE</div>
                  <div className="text-xl font-mono font-bold">{formatWinRate(ticker.winRate)}</div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Charts */}
        <div className="lg:col-span-2 space-y-4">

          {/* ── TRADE ENTERED BANNER ─────────────────────────── */}
          {ticker?.signalStatus === "active" && activeSignalRecord && (() => {
            const isBigDipper    = ticker.signalType === "big";
            const isLittleDipper = ticker.signalType === "little";
            return (
              <div className={cn(
                "rounded-xl border px-5 py-4 flex items-center justify-between gap-4",
                isLittleDipper
                  ? "border-violet-500/50 bg-violet-500/5 shadow-[0_0_20px_rgba(139,92,246,0.10)]"
                  : isBigDipper
                    ? "border-cyan-500/50 bg-cyan-500/5 shadow-[0_0_20px_rgba(6,182,212,0.12)]"
                    : isPrime
                      ? "border-amber-500/50 bg-amber-500/5 shadow-[0_0_24px_rgba(245,158,11,0.12)]"
                      : "border-primary/40 bg-primary/5 shadow-[0_0_20px_rgba(6,182,212,0.08)]"
              )}>
                <div>
                  <div className={cn(
                    "font-mono text-[10px] tracking-[0.2em] mb-1 uppercase",
                    isLittleDipper ? "text-violet-400/80" :
                    isBigDipper    ? "text-cyan-400/80" :
                    isPrime        ? "text-amber-400/70" : "text-primary/70"
                  )}>
                    {isLittleDipper ? "⭐ LITTLE DIPPER — TRADE ENTERED" :
                     isBigDipper    ? "🌟 BIG DIPPER — TRADE ENTERED" :
                     isPrime        ? "🔥 BDT PRIME — TRADE ENTERED" : "⚡ TRADE ENTERED"}
                  </div>
                  <div className="font-mono font-black text-2xl text-foreground tracking-tight">
                    {formatDateET(activeSignalRecord.entryTime)} ET
                  </div>
                  <div className="font-mono text-xs text-muted-foreground mt-1">
                    Entry <span className="text-foreground font-bold">{formatPrice(ticker.entryPrice)}</span>
                    &nbsp;·&nbsp;TP <span className="text-green-400 font-bold">{formatPrice(ticker.takeProfit)}</span>
                    &nbsp;·&nbsp;SL <span className="text-red-400 font-bold">{formatPrice(ticker.stopLoss)}</span>
                  </div>
                </div>
                {ticker.averageDown && (
                  <div className="flex flex-col items-center justify-center px-5 py-3 rounded-lg bg-orange-500/15 border border-orange-500/40 shrink-0 text-center">
                    <span className="text-2xl mb-0.5">↓</span>
                    <div className="font-mono font-black text-orange-400 text-sm tracking-widest">AVG DOWN</div>
                    <div className="font-mono text-orange-400/60 text-[9px] tracking-wider">DIP IN WINDOW</div>
                  </div>
                )}
                {!ticker.averageDown && isBigDipper && (
                  <div className="flex flex-col items-center justify-center px-5 py-3 rounded-lg bg-cyan-500/10 border border-cyan-500/40 shrink-0 text-center">
                    <span className="text-2xl mb-0.5">🌟</span>
                    <div className="font-mono font-black text-cyan-400 text-sm tracking-widest">BIG DIPPER</div>
                    <div className="font-mono text-cyan-400/60 text-[9px] tracking-wider">DEEP DIP SIGNAL</div>
                  </div>
                )}
                {!ticker.averageDown && isLittleDipper && (
                  <div className="flex flex-col items-center justify-center px-5 py-3 rounded-lg bg-violet-500/10 border border-violet-500/40 shrink-0 text-center">
                    <span className="text-2xl mb-0.5">⭐</span>
                    <div className="font-mono font-black text-violet-400 text-sm tracking-widest">LITTLE DIPPER</div>
                    <div className="font-mono text-violet-400/60 text-[9px] tracking-wider">VIP SIGNAL</div>
                  </div>
                )}
                {!ticker.averageDown && !isBigDipper && !isLittleDipper && isPrime && (
                  <div className="flex flex-col items-center justify-center px-5 py-3 rounded-lg bg-amber-500/15 border border-amber-500/40 shrink-0 text-center">
                    <span className="text-2xl mb-0.5">🔥</span>
                    <div className="font-mono font-black text-amber-400 text-sm tracking-widest">BDT PRIME</div>
                    <div className="font-mono text-amber-400/60 text-[9px] tracking-wider">HIGH QUALITY</div>
                  </div>
                )}
              </div>
            );
          })()}

          <Card>
            <CardHeader className="py-2 px-4 border-b border-border">
              <CardTitle className="text-xs font-mono flex justify-between items-center">
                <span className="text-foreground font-bold tracking-widest">{barTimeframeLabel}</span>
                <span className="text-[10px] text-muted-foreground/60 tracking-wide">DELAYED QUOTES</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 h-[360px]">
              {loadingCandles ? (
                <div className="w-full h-full flex items-center justify-center text-muted-foreground font-mono text-sm">
                  LOADING_DATA...
                </div>
              ) : (
                <CandlestickChart
                  data={candles ?? []}
                  entryPrice={chartSignal?.entryPrice ?? null}
                  stopLoss={chartSignal?.stopLoss ?? null}
                  takeProfit={chartSignal?.takeProfit ?? null}
                  entryTime={chartSignal?.entryTime ?? null}
                  signalResult={chartSignal && (chartSignal.status === "won" || chartSignal.status === "lost") ? (chartSignal.status as "won" | "lost") : null}
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-2 px-4 border-b border-border">
              <CardTitle className="text-xs font-mono text-muted-foreground flex justify-between items-center">
                <span className="text-primary font-bold tracking-widest">THE DIP · DEPTH OVER TIME</span>
                <span className="text-[10px] px-2 py-0.5 rounded border border-primary/40 text-primary bg-primary/10">
                  TALLER = DEEPER DIP
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 h-[160px]">
              {!loadingCandles && rsiData.length > 0 && (() => {
                const threshold = ticker?.config.oversoldLevel ?? 40;
                const primeThreshold = threshold - 5;
                const approach = threshold + 15;
                const zoneDip = rsiToDip(threshold);
                const primeDip = rsiToDip(primeThreshold);
                return (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rsiData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }} barCategoryGap="8%">
                      <YAxis domain={[0, 100]} hide />
                      <Tooltip
                        cursor={{ fill: 'rgba(255,255,255,0.05)', rx: 2 }}
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid hsl(215 20% 25%)',
                          borderRadius: 6,
                          fontFamily: 'monospace',
                          fontSize: 12,
                          padding: '6px 10px',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                        }}
                        itemStyle={{ color: '#e2e8f0' }}
                        labelStyle={{ color: 'hsl(215 20% 55%)', fontSize: 10, marginBottom: 2 }}
                        formatter={(value: number) => {
                          const z = dipZoneFor(value);
                          return [<span style={{ color: z.hex, fontWeight: 'bold' }}>{z.label}</span>, "THE DIP"];
                        }}
                        labelFormatter={(label: string) => label}
                      />
                      {/* Prime dip line */}
                      <ReferenceLine y={primeDip} stroke="#f59e0b" strokeDasharray="3 4" strokeWidth={1} opacity={0.5} />
                      {/* Dip zone line */}
                      <ReferenceLine y={zoneDip} stroke="hsl(var(--primary))" strokeDasharray="4 3" strokeWidth={1.5} opacity={0.9} />
                      <Bar dataKey="dip" isAnimationActive={false} radius={[2, 2, 0, 0]}>
                        {rsiData.map((entry, idx) => {
                          const isPrimeBar = entry.rsi <= primeThreshold;
                          const inZone = entry.rsi <= threshold;
                          const approaching = !inZone && entry.rsi <= approach;
                          return (
                            <Cell
                              key={idx}
                              fill={isPrimeBar ? "#f59e0b" : inZone ? "hsl(var(--primary))" : approaching ? "hsl(215 20% 38%)" : "hsl(215 20% 22%)"}
                              fillOpacity={isPrimeBar ? 1 : inZone ? 1 : approaching ? 0.7 : 0.5}
                            />
                          );
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                );
              })()}
            </CardContent>
          </Card>

          {/* OUTLOOK — company catalyst & outlook, below Dip chart */}
          {ticker?.signalStatus === "active" && (
            isVip && aiInsight
              ? (
                <Card className="bg-card/80 backdrop-blur">
                  <CardHeader className="py-3 px-4 border-b border-border">
                    <CardTitle className="text-sm font-mono text-muted-foreground flex items-center gap-2">
                      <BarChart2 className="w-4 h-4" /> OUTLOOK
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 text-sm font-mono leading-relaxed text-muted-foreground">
                    {aiInsight.insight}
                  </CardContent>
                </Card>
              )
              : !isVip && (
                <Card className="bg-card/80 backdrop-blur border-amber-500/20">
                  <CardContent className="p-4 flex items-center gap-3">
                    <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                    <div className="font-mono text-sm">
                      <span className="text-amber-400 font-bold">OUTLOOK</span>
                      <span className="text-muted-foreground ml-2">— VIP access required</span>
                    </div>
                  </CardContent>
                </Card>
              )
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">

          {/* BD Confirmation Engine — always visible */}
          {(() => {
            const lastCandle  = candles?.[candles.length - 1];
            const prevCandle  = candles?.[candles.length - 2];
            const oversold    = ticker?.config.oversoldLevel ?? 47;
            const curRsi      = lastCandle?.rsi ?? 100;
            const prevRsi     = prevCandle?.rsi ?? 100;
            const prevHigh    = prevCandle?.high ?? Infinity;

            const inZone    = curRsi <= oversold;
            const breakout  = lastCandle ? lastCandle.close > prevHigh : false;
            const upturn    = curRsi > prevRsi;
            const candleRange = lastCandle ? lastCandle.high - lastCandle.low : 0;
            const strongBar = candleRange > 0.001
              ? (lastCandle!.close - lastCandle!.low) / candleRange >= 0.50
              : false;

            const confirmed = [inZone, breakout, upturn, strongBar].filter(Boolean).length;
            const allGreen  = confirmed === 4;
            const signal    = ticker?.signalStatus === "active";

            // When a trade is already active, all 4 conditions fired at entry.
            // Freeze the panel to show "4/4 — LOCKED AT ENTRY" so it's not
            // confusing when current-candle conditions differ from the entry candle.
            const displayOk = (ok: boolean) => signal ? true : ok;
            const displayCount = signal ? 4 : confirmed;

            const rows: { label: string; ok: boolean; desc: string }[] = [
              { label: "IN ZONE",    ok: displayOk(inZone),    desc: "Price in the dip zone" },
              { label: "BREAKOUT",   ok: displayOk(breakout),  desc: "Close > prev high" },
              { label: "UPTURN",     ok: displayOk(upturn),    desc: "Score momentum rising" },
              { label: "STRONG BAR", ok: displayOk(strongBar), desc: "Close in upper range" },
            ];

            return (
              <Card className={cn(
                "border transition-colors",
                signal || allGreen
                  ? "border-primary bg-primary/5 shadow-[0_0_16px_rgba(6,182,212,0.12)]"
                  : confirmed >= 2
                    ? "border-yellow-500/40 bg-yellow-500/5"
                    : "border-border bg-card/50"
              )}>
                <CardHeader className="py-2.5 px-4 border-b border-white/5">
                  <CardTitle className="text-[11px] font-mono tracking-widest flex items-center justify-between">
                    <span className={cn(
                      "flex items-center gap-1.5",
                      signal || allGreen ? "text-primary" : confirmed >= 2 ? "text-yellow-400" : "text-muted-foreground"
                    )}>
                      <span className="text-base leading-none">{signal || allGreen ? "🚀" : confirmed >= 2 ? "⚡" : "🔍"}</span>
                      BD ENGINE
                    </span>
                    <span className={cn(
                      "text-[10px] font-bold px-2 py-0.5 rounded border font-mono tracking-wider",
                      signal || allGreen
                        ? "text-primary border-primary/50 bg-primary/10"
                        : confirmed >= 2
                          ? "text-yellow-400 border-yellow-500/40 bg-yellow-500/10"
                          : "text-muted-foreground border-border bg-muted/20"
                    )}>
                      {displayCount}/4
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 space-y-1.5">
                  {rows.map(({ label, ok, desc }) => (
                    <div key={label} className="flex items-center gap-2.5">
                      <span className={cn(
                        "text-[13px] leading-none w-4 text-center shrink-0",
                        ok ? "text-primary" : "text-muted-foreground/40"
                      )}>
                        {ok ? "✓" : "○"}
                      </span>
                      <div className="min-w-0">
                        <span className={cn(
                          "text-[10px] font-mono font-bold tracking-wider",
                          ok ? "text-foreground" : "text-muted-foreground/60"
                        )}>
                          {label}
                        </span>
                        <span className="text-[9px] font-mono text-muted-foreground/50 ml-1.5">{desc}</span>
                      </div>
                    </div>
                  ))}
                  <div className={cn(
                    "mt-2 pt-2 border-t text-center font-mono font-bold tracking-widest uppercase",
                    signal || allGreen
                      ? "border-primary/20 text-primary"
                      : confirmed >= 2
                        ? "border-yellow-500/20 text-yellow-400/70"
                        : "border-white/5 text-muted-foreground/30"
                  )}>
                    <div className="text-[9px]">
                      {signal
                        ? "ALL CONFIRMED — SIGNAL ACTIVE"
                        : allGreen
                          ? "ALL CONFIRMED — SIGNAL ACTIVE"
                          : confirmed >= 2
                            ? `${displayCount}/4 — APPROACHING SETUP`
                            : "MONITORING"}
                    </div>
                    {signal && (
                      <div className="text-[8px] font-mono font-normal text-muted-foreground/40 tracking-wider mt-0.5 normal-case">
                        All 4 conditions met at entry · trade locked in
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          {ticker?.signalStatus === "active" && (() => {
            const optSpreadQ = ticker.optionSignal?.spreadQuality;
            const preferStock = optSpreadQ === "extreme" || optSpreadQ === "wide";
            return (
            <Card className={cn(
              "border-primary bg-primary/5 shadow-[0_0_20px_rgba(6,182,212,0.1)]",
              preferStock && "ring-1 ring-green-500/30"
            )}>
              <CardHeader className="py-3 px-4 border-b border-primary/20">
                <CardTitle className="text-sm font-mono text-primary flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <Activity className="w-4 h-4" /> BDT_SETUP
                  </span>
                  <div className="flex items-center gap-1.5">
                    {preferStock && (
                      <span className="text-[9px] font-mono font-bold text-green-400 border border-green-500/40 bg-green-500/10 px-1.5 py-0.5 rounded tracking-widest">
                        ★ PREFERRED PLAY
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-muted-foreground border border-border px-1.5 py-0.5 rounded tracking-widest">SHARES</span>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-mono text-muted-foreground">ENTRY</div>
                    <div className="font-mono text-lg">{formatPrice(ticker.entryPrice)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-muted-foreground">TRIGGERED</div>
                    <div className="font-mono text-sm">{formatDateET(activeSignalRecord?.entryTime)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-green-500">TAKE_PROFIT</div>
                    <div className="font-mono text-lg text-green-400">{formatPrice(ticker.takeProfit)}</div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-destructive">STOP_LOSS</div>
                    <div className="font-mono text-lg text-red-400">{formatPrice(ticker.stopLoss)}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
            );
          })()}

          {/* Option Signal — VIP only */}
          {ticker?.signalStatus === "active" && (
            (isVip || todayUnlocked) && ticker.optionSignal
              ? (
                <OptionSignalCard
                  opt={ticker.optionSignal}
                  symbol={safeSymbol}
                  stockEntry={ticker.entryPrice ?? ticker.lastPrice ?? 0}
                  stockNow={ticker.lastPrice ?? null}
                />
              )
              : !isVip && (
                <div className="relative rounded-xl overflow-hidden">
                  {/* Ghost / blurred preview */}
                  <div className="blur-sm pointer-events-none select-none opacity-50 bg-green-950/30 border border-green-500/25 rounded-xl px-5 py-4">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="w-2 h-2 rounded-full bg-green-400 shrink-0" />
                      <span className="font-mono text-xs font-bold text-green-400/80 tracking-widest">CALL OPTION PLAY · ESTIMATED</span>
                    </div>
                    <div className="font-mono text-lg font-bold text-green-200 mb-4">{safeSymbol} $000C 00/00/00</div>
                    <div className="grid grid-cols-3 gap-3 font-mono mb-3">
                      {["OPTION ENTRY", "OPTION NOW", "GAIN / LOSS"].map(label => (
                        <div key={label} className="bg-green-900/20 rounded-lg p-4">
                          <div className="text-green-400/60 text-xs mb-1 tracking-wide">{label}</div>
                          <div className="text-green-300 font-black text-3xl">$0.00</div>
                          <div className="text-green-400/50 text-xs mt-1">per contract</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* Lock overlay — changes based on daily unlock state */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/20 backdrop-blur-[1px] px-4 text-center">
                    {canUnlockMore ? (
                      // Unlocks remaining — offer the free peek
                      <>
                        <div className="flex items-center gap-2 bg-green-500/15 border border-green-500/30 rounded-full px-4 py-1.5">
                          <Zap className="w-3.5 h-3.5 text-green-400" />
                          <span className="font-mono text-xs font-bold text-green-400 tracking-widest">
                            {unlocksLeft} OF {unlockLimit} SIGNAL{unlockLimit > 1 ? "S" : ""} LEFT THIS WEEK
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-muted-foreground leading-relaxed max-w-[220px]">
                          Unlock this week's options signal for <span className="text-foreground font-bold">{safeSymbol}</span>. Resets every Sunday.
                        </p>
                        <button
                          onClick={() => claimUnlock(safeSymbol!)}
                          className="font-mono text-xs font-bold bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-300 px-5 py-2 rounded-lg transition-colors"
                        >
                          UNLOCK {safeSymbol} SIGNAL →
                        </button>
                        <a
                          href="http://www.findbettertrades.com/vipupgrade?utm_campaign=bigdipper&utm_source=big-dipper-options-lock&utm_medium=sup"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[10px] text-muted-foreground/50 hover:text-amber-400/70 underline underline-offset-2 transition-colors"
                        >
                          Get unlimited signals with VIP →
                        </a>
                      </>
                    ) : (
                      // All unlocks used today — free → push 2-year; standard → push VIP
                      user?.tier === "free" ? (
                        <>
                          <div className="flex items-center gap-2 bg-amber-500/20 border border-amber-500/40 rounded-full px-4 py-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                            <span className="font-mono text-xs font-bold text-amber-400 tracking-widest">
                              1/1 USED THIS WEEK
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-muted-foreground leading-relaxed max-w-[240px]">
                            You've used your free signal for this week. Resets Sunday — or upgrade to 2-year access for 3 signals/week and the full dashboard.
                          </p>
                          <a
                            href="http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=big-dipper-options-lock-used-free&utm_medium=sup"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 px-5 py-2 rounded-lg transition-colors"
                          >
                            UPGRADE TO 2-YEAR →
                          </a>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 bg-amber-500/20 border border-amber-500/40 rounded-full px-4 py-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                            <span className="font-mono text-xs font-bold text-amber-400 tracking-widest">
                              {unlockLimit}/{unlockLimit} USED THIS WEEK
                            </span>
                          </div>
                          <p className="font-mono text-[11px] text-muted-foreground leading-relaxed max-w-[240px]">
                            You've used all {unlockLimit} of this week's signals. Resets Sunday — or go VIP for unlimited access to every signal.
                          </p>
                          <a
                            href="http://www.findbettertrades.com/vipupgrade?utm_campaign=bigdipper&utm_source=big-dipper-options-lock-used-standard&utm_medium=sup"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 px-5 py-2 rounded-lg transition-colors"
                          >
                            UPGRADE TO VIP →
                          </a>
                        </>
                      )
                    )}
                  </div>
                </div>
              )
          )}


          <Card>
            <CardHeader className="py-3 px-4 border-b border-border">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-mono text-muted-foreground">BDT_HISTORY</CardTitle>
                {ticker && ticker.recentSignals.length > 0 && (() => {
                  const completed = ticker.recentSignals.filter(s => s.status === "won" || s.status === "lost");
                  const wins = completed.filter(s => s.status === "won").length;
                  const wr = completed.length > 0 ? ((wins / completed.length) * 100).toFixed(1) : null;
                  return (
                    <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                      <span>{ticker.recentSignals.length} trades</span>
                      {wr && <span className="text-green-400 font-bold">{wr}% WR</span>}
                    </div>
                  );
                })()}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border">
                {(showAllHistory ? ticker?.recentSignals : ticker?.recentSignals?.slice(0, 4))?.map(sig => (
                  <div key={sig.id} className={cn(
                    "px-3 py-2.5 flex justify-between items-center text-sm font-mono group",
                    sig.source === "backtest" && "opacity-60"
                  )}>
                    <div>
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-muted-foreground text-[10px]">{formatDateET(sig.entryTime)}</span>
                        {sig.source === "backtest" ? (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-muted/40 text-muted-foreground tracking-wider">BT</span>
                        ) : (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-primary/10 text-primary tracking-wider">LIVE</span>
                        )}
                      </div>
                      <div className={cn(
                        "font-bold text-xs uppercase",
                        sig.status === "won" ? "text-green-500" :
                        sig.status === "lost" ? "text-destructive" : "text-yellow-500"
                      )}>
                        {sig.status}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        {sig.pnlPercent != null ? (
                          <div className={cn("font-bold", sig.pnlPercent > 0 ? "text-green-500" : "text-destructive")}>
                            {sig.pnlPercent > 0 ? "+" : ""}{sig.pnlPercent.toFixed(2)}%
                          </div>
                        ) : (
                          sig.status === "active" && sig.currentPrice ? (
                            <div className="text-primary text-xs">${sig.currentPrice.toFixed(2)}</div>
                          ) : "—"
                        )}
                      </div>
                      {isAdmin && (
                        <button
                          onClick={() => { if (confirm("Delete this signal record?")) deleteSignal.mutate(sig.id); }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-destructive/20 text-destructive/60 hover:text-destructive"
                          title="Delete signal (admin)"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {(ticker?.recentSignals?.length ?? 0) > 4 && (
                  <button
                    onClick={() => setShowAllHistory(v => !v)}
                    className="w-full py-2 text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors border-t border-border"
                  >
                    {showAllHistory ? "▲ SHOW LESS" : `▼ SHOW ALL (${ticker?.recentSignals.length})`}
                  </button>
                )}
                {ticker?.recentSignals.length === 0 && (
                  <div className="p-6 text-center text-muted-foreground font-mono text-xs">NO_HISTORY</div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
