/**
 * Risk-reward re-optimizer for B.D.T.
 *
 * Unlike optimize.ts (which scored by win rate and allowed stops up to 18–25%),
 * this script optimizes with tight, volatility-scaled stops and a configurable
 * scoring philosophy (expectancy-first or win-rate-first). It can also fetch +
 * fold in NEW candidate tickers without touching tickers.ts.
 *
 * It changes NOTHING live: reads/fetches cached bars, writes proposed configs +
 * before/after stats to .local/state/bdt-reopt-<KEY>.json and prints a table.
 *
 * Modes:
 *   MODE=fetch                  — fetch any uncached tickers (existing + NEW), exit
 *   (default)                   — optimize all cached/fetchable tickers
 *
 * Env:
 *   VARIANT=A|B|C|D|E           — scoring variant (default E)
 *   RESET=1                     — ignore prior partial output, start fresh
 *   MODE=fetch                  — fetch only
 *
 * Optimize runs resume: results are written after every ticker, so re-running
 * picks up where a timed-out run left off.
 *
 * Run: pnpm --filter @workspace/api-server exec tsx src/scripts/reoptimize.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runBacktest } from "../lib/strategy";
import { fetch30mBarsRange, type RawCandle } from "../lib/polygon";
import { TICKER_CONFIGS, type TickerConfig } from "../lib/tickers";

const ROOT = "/home/runner/workspace";
const CACHE_DIR = join(ROOT, ".local/state/bdt-bars");
const LOOKBACK_MONTHS = 24;

// ── NEW candidate tickers (high-volume S&P 500 + a few 2x leveraged) ───────────
// These are NOT in tickers.ts yet — the optimizer fetches their bars and proposes
// configs so the user can review before anything goes live.
const NEW_TICKERS: Record<string, string> = {
  // High-volume large caps / S&P 500
  CAT:  "Caterpillar Inc.",
  QQQ:  "Invesco QQQ Trust",
  F:    "Ford Motor Co.",
  BAC:  "Bank of America Corp.",
  INTC: "Intel Corp.",
  MU:   "Micron Technology",
  PFE:  "Pfizer Inc.",
  XOM:  "Exxon Mobil Corp.",
  DIS:  "Walt Disney Co.",
  GM:   "General Motors Co.",
  CSCO: "Cisco Systems Inc.",
  KO:   "Coca-Cola Co.",
  WFC:  "Wells Fargo & Co.",
  GS:   "Goldman Sachs Group",
  NKE:  "Nike Inc.",
  MCD:  "McDonald's Corp.",
  COIN: "Coinbase Global Inc.",
  SOFI: "SoFi Technologies",
  LLY:  "Eli Lilly & Co.",
  GE:   "GE Aerospace",
  QCOM: "Qualcomm Inc.",
  SMCI: "Super Micro Computer",
  // More 2x leveraged single-stock ETFs (quick movers)
  AAPU: "Direxion Daily AAPL Bull 2X",
  GGLL: "Direxion Daily GOOGL Bull 2X",
};

// Leverage classification — leveraged products move 2–3x so they get wider stop grids.
const LEVERAGED_2X = new Set(["TSLL", "AMZU", "MSFU", "NVDL", "AAPU", "GGLL"]);
const LEVERAGED_3X = new Set(["TQQQ", "SPXL", "SOXL"]);

// Tickers with ≤12 months of real history (new ETFs, leveraged products)
const THIN_HISTORY = new Set([
  "NASA", "UFO", "TSLL", "AMZU", "MSFU", "TQQQ", "NVDL", "SPXL", "SOXL", "SPCX",
  "AAPU", "GGLL", "SOFI", "COIN",
]);

const DEFAULT_BEFORE: Omit<TickerConfig, "name"> = {
  rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3, stopLossPct: 10,
};

interface BarsFile { symbol: string; bars: RawCandle[]; }

function dateStr(d: Date) { return d.toISOString().slice(0, 10); }
function cacheFile(symbol: string) { return join(CACHE_DIR, `${symbol}.json`); }

/** Load bars from cache, or fetch from Polygon and cache them. Returns null if no data. */
async function loadBars(symbol: string): Promise<RawCandle[] | null> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = cacheFile(symbol);
  if (existsSync(file)) {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as BarsFile;
    return parsed.bars.map((b) => ({ ...b, time: new Date(b.time) }));
  }
  const to = new Date();
  const from = new Date(to.getTime() - LOOKBACK_MONTHS * 30 * 24 * 60 * 60 * 1000);
  try {
    const bars = await fetch30mBarsRange(symbol, dateStr(from), dateStr(to), { strict: true });
    if (!bars.length) return null;
    writeFileSync(file, JSON.stringify({ symbol, from: dateStr(from), to: dateStr(to), bars }));
    return bars;
  } catch (e) {
    console.log(`  ${symbol}: fetch failed — ${(e as Error).message.slice(0, 80)}`);
    return null;
  }
}

// ─── Volatility: stdev of daily returns (%) ──────────────────────────────────
function dailyVolPct(candles: RawCandle[]): number {
  const byDay = new Map<string, number>();
  for (const c of candles) byDay.set(c.time.toISOString().slice(0, 10), c.close);
  const closes = [...byDay.values()];
  if (closes.length < 5) return 3;
  const rets: number[] = [];
  for (let i = 1; i < closes.length; i++) rets.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  const mean = rets.reduce((a, r) => a + r, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length;
  return Math.sqrt(variance) * 100;
}

type Bucket = "LOW" | "MED" | "HIGH" | "EXTREME";
function volBucket(v: number): Bucket {
  if (v < 1.5) return "LOW";
  if (v < 2.5) return "MED";
  if (v < 4) return "HIGH";
  return "EXTREME";
}

// Tight, volatility-scaled stop grids — hard cap so NO unleveraged loss is worse than -12%.
const SL_BY_BUCKET: Record<Bucket, number[]> = {
  LOW:     [3, 4, 5, 6],
  MED:     [4, 5, 6, 8],
  HIGH:    [5, 6, 8, 10],
  EXTREME: [6, 8, 10, 12],
};
// Leveraged products need wider stops (they move 2–3x), but still capped.
function slGridFor(symbol: string, bucket: Bucket): number[] {
  if (LEVERAGED_3X.has(symbol)) return [10, 12, 15, 18];
  if (LEVERAGED_2X.has(symbol)) return [8, 10, 12, 15];
  return SL_BY_BUCKET[bucket];
}

const RSI_PERIODS = [14, 28, 36];
const OVERSOLD = [38, 40, 42, 44, 46, 48, 50, 52];
const BIG_DELTAS = [4, 6, 9];

// ─── Tuning philosophies ─────────────────────────────────────────────────────
interface Variant {
  key: string;
  label: string;
  tpMultiples: number[]; // TP = SL × multiple
  tpCap: number;         // skip targets above this (kills overfit fantasy targets)
  tpMin: number;         // skip targets below this (no absurdly tiny targets)
  wrFloor: number;
  pfFloor: number;
  expFloor: number;      // minimum expectancy %/trade to qualify (real edge)
  wrFirst: boolean;      // true = maximize win rate; false = maximize expectancy
}
const VARIANTS: Variant[] = [
  { key: "A", label: "Legit R:R", tpMultiples: [1.0, 1.25, 1.5, 2.0, 2.5], tpCap: 18, tpMin: 0, wrFloor: 60, pfFloor: 1.3, expFloor: 0, wrFirst: false },
  { key: "B", label: "High WR",   tpMultiples: [0.5, 0.75, 1.0, 1.25, 1.5], tpCap: 15, tpMin: 0, wrFloor: 80, pfFloor: 1.3, expFloor: 0, wrFirst: false },
  { key: "C", label: "Balanced",  tpMultiples: [0.75, 1.0, 1.25, 1.5, 2.0], tpCap: 16, tpMin: 0, wrFloor: 72, pfFloor: 1.3, expFloor: 0, wrFirst: false },
  { key: "D", label: "KeepList",  tpMultiples: [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5], tpCap: 16, tpMin: 0, wrFloor: 55, pfFloor: 1.2, expFloor: 0, wrFirst: false },
  // E: win-rate-first keep-list. Small "slingshot" targets allowed; moderate stops.
  // Maximize win rate subject to genuine profitability (PF + expectancy floors).
  { key: "E", label: "HighWR-Keep", tpMultiples: [0.4, 0.5, 0.6, 0.75, 1.0, 1.25, 1.5], tpCap: 25, tpMin: 1.5, wrFloor: 0, pfFloor: 1.4, expFloor: 0.8, wrFirst: true },
];

function minTrades(symbol: string): number {
  return THIN_HISTORY.has(symbol) ? 6 : 15;
}

interface Stats {
  trades: number; wins: number; losses: number; winRate: number;
  bigTrades: number; littleTrades: number; bigWR: number; littleWR: number;
  avgWinPct: number; avgLossPct: number; maxLossPct: number;
  profitFactor: number; expectancy: number;
}

function statsFor(candles: RawCandle[], config: TickerConfig): Stats {
  const signals = runBacktest(candles, config).filter((s) => s.status !== "pending");
  const wins = signals.filter((s) => s.status === "won");
  const losses = signals.filter((s) => s.status === "lost");
  const totalWin = wins.reduce((a, s) => a + (s.pnlPercent ?? 0), 0);
  const totalLoss = Math.abs(losses.reduce((a, s) => a + (s.pnlPercent ?? 0), 0));
  const n = signals.length;
  const bigSigs = signals.filter((s) => s.signalType === "big");
  const litSigs = signals.filter((s) => s.signalType === "little");
  const maxLoss = losses.length ? Math.min(...losses.map((s) => s.pnlPercent ?? 0)) : 0;
  return {
    trades: n, wins: wins.length, losses: losses.length,
    winRate: n ? (wins.length / n) * 100 : 0,
    bigTrades: bigSigs.length, littleTrades: litSigs.length,
    bigWR: bigSigs.length ? (bigSigs.filter((s) => s.status === "won").length / bigSigs.length) * 100 : 0,
    littleWR: litSigs.length ? (litSigs.filter((s) => s.status === "won").length / litSigs.length) * 100 : 0,
    avgWinPct: wins.length ? totalWin / wins.length : 0,
    avgLossPct: losses.length ? -totalLoss / losses.length : 0,
    maxLossPct: maxLoss,
    profitFactor: totalLoss > 0 ? totalWin / totalLoss : totalWin > 0 ? 99 : 0,
    expectancy: n ? (totalWin - totalLoss) / n : 0,
  };
}

function score(s: Stats, v: Variant): number {
  if (s.profitFactor <= v.pfFloor || s.expectancy < v.expFloor || s.winRate < v.wrFloor) return -Infinity;
  if (v.wrFirst) {
    // Maximize win rate; expectancy + PF break ties. Floors above guarantee real edge.
    return s.winRate * 1000 + s.expectancy * 10 + Math.min(s.profitFactor, 3);
  }
  return s.expectancy * Math.log2(s.trades + 2) * Math.min(s.profitFactor, 3) * (1 + s.winRate / 300);
}

interface Candidate { config: TickerConfig; stats: Stats; }

function optimize(symbol: string, name: string, candles: RawCandle[], bucket: Bucket, v: Variant): Candidate | null {
  const MIN = minTrades(symbol);
  const slGrid = slGridFor(symbol, bucket);
  let best: Candidate | null = null;
  let bestScore = -Infinity;

  for (const rsiPeriod of RSI_PERIODS)
    for (const oversoldLevel of OVERSOLD)
      for (const d of BIG_DELTAS) {
        const bigDipperLevel = Math.max(26, oversoldLevel - d);
        for (const stopLossPct of slGrid)
          for (const mult of v.tpMultiples) {
            const takeProfitPct = Math.round(stopLossPct * mult * 10) / 10;
            if (takeProfitPct > v.tpCap || takeProfitPct < v.tpMin) continue;
            const config: TickerConfig = { rsiPeriod, oversoldLevel, bigDipperLevel, takeProfitPct, stopLossPct, name };
            const stats = statsFor(candles, config);
            if (stats.trades < MIN) continue;
            const sc = score(stats, v);
            if (sc > bestScore) { bestScore = sc; best = { config, stats }; }
          }
      }
  return best;
}

interface Entry {
  bucket: Bucket; vol: number; isNew: boolean; leverage: "1x" | "2x" | "3x";
  before: { config: TickerConfig; stats: Stats };
  after: { config: TickerConfig; stats: Stats } | null;
}

async function main() {
  const existing = Object.keys(TICKER_CONFIGS);
  const fresh = Object.keys(NEW_TICKERS).filter((s) => !(s in TICKER_CONFIGS));
  const allSymbols = [...existing, ...fresh];
  const nameOf = (s: string): string => TICKER_CONFIGS[s]?.name ?? NEW_TICKERS[s] ?? s;
  const beforeConfigOf = (s: string): TickerConfig =>
    TICKER_CONFIGS[s] ?? { ...DEFAULT_BEFORE, name: nameOf(s) };
  const levOf = (s: string): "1x" | "2x" | "3x" =>
    LEVERAGED_3X.has(s) ? "3x" : LEVERAGED_2X.has(s) ? "2x" : "1x";

  const mode = process.env.MODE ?? "opt";

  if (mode === "fetch") {
    console.log("=== Fetching bars for uncached tickers ===");
    let fetched = 0;
    for (const s of allSymbols) {
      if (existsSync(cacheFile(s))) continue;
      process.stdout.write(`  fetch ${s.padEnd(6)} `);
      const bars = await loadBars(s);
      console.log(bars ? `${bars.length} bars` : "NO DATA");
      if (bars) fetched++;
    }
    const missing = allSymbols.filter((s) => !existsSync(cacheFile(s)));
    console.log(`\nFetched ${fetched}. Still missing: ${missing.join(", ") || "none"}`);
    process.exit(0);
  }

  const only = (process.env.VARIANT ?? "E").toUpperCase();
  const variant = VARIANTS.find((v) => v.key === only) ?? VARIANTS[VARIANTS.length - 1];
  const outFile = join(ROOT, `.local/state/bdt-reopt-${variant.key}.json`);
  const RESET = process.env.RESET === "1";

  const out: Record<string, Entry> = RESET || !existsSync(outFile)
    ? {}
    : (JSON.parse(readFileSync(outFile, "utf8")) as Record<string, Entry>);

  const todo = allSymbols.filter((s) => !(s in out));
  console.log(`Variant ${variant.key} (${variant.label}) — ${todo.length} to do, ${Object.keys(out).length} cached.\n`);

  for (const symbol of todo) {
    const candles = await loadBars(symbol);
    if (!candles || candles.length < 30) {
      console.log(`  ${symbol.padEnd(6)} no/insufficient data — skipped`);
      continue;
    }
    const vol = dailyVolPct(candles);
    const bucket = volBucket(vol);
    const beforeCfg = beforeConfigOf(symbol);
    const before = { config: beforeCfg, stats: statsFor(candles, beforeCfg) };
    const after = optimize(symbol, nameOf(symbol), candles, bucket, variant);
    out[symbol] = { bucket, vol, isNew: symbol in NEW_TICKERS && !(symbol in TICKER_CONFIGS), leverage: levOf(symbol), before, after };
    writeFileSync(outFile, JSON.stringify(out, null, 2));
    const a = after?.stats;
    console.log(
      `  ${symbol.padEnd(6)} ${levOf(symbol)} ${bucket.padEnd(7)} ` +
      (a ? `WR ${a.winRate.toFixed(0)}% exp ${a.expectancy.toFixed(2)} PF ${a.profitFactor.toFixed(2)} maxL ${a.maxLossPct.toFixed(0)} tp/sl ${after!.config.takeProfitPct}/${after!.config.stopLossPct}` : "— no qualifying config —"),
    );
  }

  console.log(`\nOutput: ${outFile} (${Object.keys(out).length} tickers)`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
