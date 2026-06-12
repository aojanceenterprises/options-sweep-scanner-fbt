/**
 * Risk-reward re-optimizer for B.D.T.
 *
 * Unlike optimize.ts (which scored by win rate and allowed stops up to 18–25%),
 * this script optimizes for REAL expectancy with tight, volatility-scaled stops
 * and a reward that meets or beats risk (TP = SL × multiple, multiple ≥ 1.0).
 *
 * It changes NOTHING live: reads cached bars, writes proposed configs +
 * before/after stats to .local/state/bdt-reoptimized.json and prints a table.
 *
 * Run: pnpm --filter @workspace/api-server exec tsx src/scripts/reoptimize.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runBacktest } from "../lib/strategy";
import { type RawCandle } from "../lib/polygon";
import { TICKER_CONFIGS, type TickerConfig } from "../lib/tickers";

const ROOT = "/home/runner/workspace";
const CACHE_DIR = join(ROOT, ".local/state/bdt-bars");
const OUT_FILE = join(ROOT, ".local/state/bdt-reoptimized.json");

const THIN_HISTORY = new Set(["NASA", "UFO", "TSLL", "AMZU", "MSFU", "TQQQ", "NVDL", "SPXL", "SOXL", "SPCX"]);

interface BarsFile { symbol: string; bars: RawCandle[]; }

function loadCached(symbol: string): RawCandle[] | null {
  const file = join(CACHE_DIR, `${symbol}.json`);
  if (!existsSync(file)) return null;
  const parsed = JSON.parse(readFileSync(file, "utf8")) as BarsFile;
  return parsed.bars.map((b) => ({ ...b, time: new Date(b.time) }));
}

// ─── Volatility: stdev of daily returns (%) ──────────────────────────────────
function dailyVolPct(candles: RawCandle[]): number {
  const byDay = new Map<string, number>();
  for (const c of candles) byDay.set(c.time.toISOString().slice(0, 10), c.close); // last close wins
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

// Tight, volatility-scaled stop grids — hard cap so NO loss is ever worse than -12%.
const SL_BY_BUCKET: Record<Bucket, number[]> = {
  LOW:     [2, 2.5, 3, 4, 5],
  MED:     [3, 4, 5, 6, 8],
  HIGH:    [4, 5, 6, 8, 10],
  EXTREME: [6, 8, 10, 12],
};

const RSI_PERIODS = [14, 28, 36];
const OVERSOLD = [38, 40, 42, 44, 46, 48, 50, 52];
const BIG_DELTAS = [4, 6, 9];

// ─── Two tuning philosophies ─────────────────────────────────────────────────
interface Variant {
  key: string;
  label: string;
  tpMultiples: number[]; // TP = SL × multiple
  tpCap: number;         // skip targets above this (kills overfit fantasy targets)
  wrFloor: number;
  pfFloor: number;
}
const VARIANTS: Variant[] = [
  // A: reward must meet/beat risk. Best expectancy, lower WR (~60s).
  { key: "A", label: "Legit R:R", tpMultiples: [1.0, 1.25, 1.5, 2.0, 2.5], tpCap: 18, wrFloor: 60, pfFloor: 1.3 },
  // B: keep high win rate (80s) but with tight stops; smaller targets allowed.
  { key: "B", label: "High WR",   tpMultiples: [0.5, 0.75, 1.0, 1.25, 1.5], tpCap: 15, wrFloor: 80, pfFloor: 1.3 },
  // C: balanced — tight stops, WR floor in the 70s, targets flex around risk.
  { key: "C", label: "Balanced",  tpMultiples: [0.75, 1.0, 1.25, 1.5, 2.0], tpCap: 16, wrFloor: 72, pfFloor: 1.3 },
  // D: keep the watchlist — tight stops, target flexes freely, rank by expectancy,
  // keep any genuinely profitable ticker (WR lands where it naturally falls).
  { key: "D", label: "KeepList",  tpMultiples: [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5], tpCap: 16, wrFloor: 55, pfFloor: 1.2 },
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

// Score by expectancy (real money/trade) × confidence × profit factor, with a
// gentle nudge toward higher win rate. Hard floors keep it a sound setup.
function score(s: Stats, v: Variant): number {
  if (s.profitFactor <= v.pfFloor || s.expectancy <= 0 || s.winRate < v.wrFloor) return -Infinity;
  return s.expectancy * Math.log2(s.trades + 2) * Math.min(s.profitFactor, 3) * (1 + s.winRate / 300);
}

interface Candidate { config: TickerConfig; stats: Stats; }

function optimize(symbol: string, name: string, candles: RawCandle[], bucket: Bucket, v: Variant): Candidate | null {
  const MIN = minTrades(symbol);
  const slGrid = SL_BY_BUCKET[bucket];
  let best: Candidate | null = null;
  let bestScore = -Infinity;

  for (const rsiPeriod of RSI_PERIODS)
    for (const oversoldLevel of OVERSOLD)
      for (const d of BIG_DELTAS) {
        const bigDipperLevel = Math.max(26, oversoldLevel - d);
        for (const stopLossPct of slGrid)
          for (const mult of v.tpMultiples) {
            const takeProfitPct = Math.round(stopLossPct * mult * 10) / 10;
            if (takeProfitPct > v.tpCap) continue;
            const config: TickerConfig = {
              rsiPeriod, oversoldLevel, bigDipperLevel, takeProfitPct, stopLossPct, name,
            };
            const stats = statsFor(candles, config);
            if (stats.trades < MIN) continue;
            const sc = score(stats, v);
            if (sc > bestScore) { bestScore = sc; best = { config, stats }; }
          }
      }
  return best;
}

interface Result {
  bucket: Bucket; vol: number;
  before: { config: TickerConfig; stats: Stats };
  A: { config: TickerConfig; stats: Stats } | null;
  B: { config: TickerConfig; stats: Stats } | null;
}

async function main() {
  const symbols = Object.keys(TICKER_CONFIGS);
  const only = (process.env.VARIANT ?? "").toUpperCase(); // "A" | "B" | ""
  const variant = VARIANTS.find((v) => v.key === only) ?? VARIANTS[0];
  const outFile = join(ROOT, `.local/state/bdt-reopt-${variant.key}.json`);
  console.log(`Re-optimizing ${symbols.length} tickers — variant ${variant.key} (${variant.label})...\n`);

  const out: Record<string, { bucket: Bucket; vol: number;
    before: { config: TickerConfig; stats: Stats };
    after: { config: TickerConfig; stats: Stats } | null }> = {};

  for (const symbol of symbols) {
    const candles = loadCached(symbol);
    if (!candles || candles.length < 30) { console.log(`${symbol.padEnd(6)} (no cache)`); continue; }
    const vol = dailyVolPct(candles);
    const bucket = volBucket(vol);
    const beforeCfg = TICKER_CONFIGS[symbol];
    const before = { config: beforeCfg, stats: statsFor(candles, beforeCfg) };
    const after = optimize(symbol, beforeCfg.name, candles, bucket, variant);
    out[symbol] = { bucket, vol, before, after };
    const a = after?.stats;
    console.log(
      `  ${symbol.padEnd(6)} ${bucket.padEnd(7)} ` +
      (a ? `WR ${a.winRate.toFixed(0)}% exp ${a.expectancy.toFixed(2)} maxL ${a.maxLossPct.toFixed(0)} tp/sl ${after!.config.takeProfitPct}/${after!.config.stopLossPct}` : "— none —"),
    );
  }

  writeFileSync(outFile, JSON.stringify(out, null, 2));
  console.log(`\nOutput: ${outFile}`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
