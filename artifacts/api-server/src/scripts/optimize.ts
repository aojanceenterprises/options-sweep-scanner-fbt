/**
 * Deep per-ticker backtest optimizer for B.D.T.
 *
 * Imports the REAL runBacktest so tuned params exactly match production behavior.
 * Fetches full multi-year 30m history (paginated), caches it to disk, then grid
 * searches each ticker for the best (rsiPeriod, oversoldLevel, bigDipperLevel, TP, SL).
 *
 * Modes:
 *   MODE=fetch   — fetch uncached tickers (up to MAX_FETCH at a time), then exit
 *   MODE=opt     — run optimizer on all cached tickers, write results JSON
 *   (default)    — fetch then optimize in one pass
 *
 * Run:
 *   pnpm --filter @workspace/api-server exec tsx src/scripts/optimize.ts
 *   MODE=fetch MAX_FETCH=15 pnpm --filter @workspace/api-server exec tsx src/scripts/optimize.ts
 *   REFETCH=1   pnpm --filter @workspace/api-server exec tsx src/scripts/optimize.ts
 *
 * Env:  LOOKBACK_MONTHS (default 24), REFETCH=1 to ignore cache, MAX_FETCH (default 15)
 */
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runBacktest } from "../lib/strategy";
import { fetch30mBarsRange, type RawCandle } from "../lib/polygon";
import { TICKER_CONFIGS, type TickerConfig } from "../lib/tickers";

const LOOKBACK_MONTHS = Number(process.env.LOOKBACK_MONTHS ?? 24);
const REFETCH = process.env.REFETCH === "1";
const ROOT = "/home/runner/workspace";
const CACHE_DIR = join(ROOT, ".local/state/bdt-bars");
const OUT_FILE = join(ROOT, ".local/state/bdt-optimized.json");

// Tickers with ≤12 months of real history (new ETFs, leveraged products)
const THIN_HISTORY = new Set(["NASA", "UFO", "TSLL", "AMZU", "MSFU", "TQQQ", "NVDL", "SPXL", "SOXL", "SPCX"]);
// 3× leveraged ETFs that need much wider TP/SL
const LEVERAGED_3X = new Set(["TQQQ", "SPXL", "SOXL"]);
// 2× leveraged ETFs
const LEVERAGED_2X = new Set(["TSLL", "AMZU", "MSFU", "NVDL", "AAPU"]);

interface BarsFile { symbol: string; from: string; to: string; bars: RawCandle[]; }

function dateStr(d: Date) { return d.toISOString().slice(0, 10); }
function cacheFile(symbol: string) { return join(CACHE_DIR, `${symbol}.json`); }

async function loadBars(symbol: string): Promise<RawCandle[]> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = cacheFile(symbol);
  if (!REFETCH && existsSync(file)) {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as BarsFile;
    return parsed.bars.map((b) => ({ ...b, time: new Date(b.time) }));
  }
  const to = new Date();
  const from = new Date(to.getTime() - LOOKBACK_MONTHS * 30 * 24 * 60 * 60 * 1000);
  const bars = await fetch30mBarsRange(symbol, dateStr(from), dateStr(to), { strict: true });
  writeFileSync(file, JSON.stringify({ symbol, from: dateStr(from), to: dateStr(to), bars }));
  return bars;
}

interface Stats {
  trades: number; wins: number; losses: number; winRate: number;
  bigTrades: number; bigWins: number; littleTrades: number; littleWins: number;
  bigWR: number; littleWR: number;
  avgWinPct: number; avgLossPct: number; profitFactor: number; expectancy: number;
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
  return {
    trades: n,
    wins: wins.length,
    losses: losses.length,
    winRate: n ? (wins.length / n) * 100 : 0,
    bigTrades: bigSigs.length,
    bigWins: bigSigs.filter((s) => s.status === "won").length,
    littleTrades: litSigs.length,
    littleWins: litSigs.filter((s) => s.status === "won").length,
    bigWR: bigSigs.length ? (bigSigs.filter((s) => s.status === "won").length / bigSigs.length) * 100 : 0,
    littleWR: litSigs.length ? (litSigs.filter((s) => s.status === "won").length / litSigs.length) * 100 : 0,
    avgWinPct: wins.length ? totalWin / wins.length : 0,
    avgLossPct: losses.length ? -totalLoss / losses.length : 0,
    profitFactor: totalLoss > 0 ? totalWin / totalLoss : totalWin > 0 ? 99 : 0,
    expectancy: n ? (totalWin - totalLoss) / n : 0,
  };
}

// ─── Grid definitions ──────────────────────────────────────────────────────────
const RSI_PERIODS = [14, 28, 36];
const OVERSOLD    = [38, 40, 42, 44, 46, 48, 50, 52];
const BIG_DELTAS  = [4, 5, 6, 7, 9];     // bigDipperLevel = oversoldLevel - delta
// Standard TP/SL (non-leveraged)
const TP_STD = [1.5, 2, 2.5, 3, 3.5, 4, 5, 6];
const SL_STD = [7, 8, 10, 12, 15, 18];
// 2× leveraged TP/SL
const TP_2X  = [3, 4, 5, 6, 8, 10];
const SL_2X  = [8, 10, 12, 15, 18, 20];
// 3× leveraged TP/SL
const TP_3X  = [5, 6, 8, 10, 12, 15];
const SL_3X  = [10, 12, 15, 18, 20, 25];

function getGridTP(symbol: string): number[] {
  if (LEVERAGED_3X.has(symbol)) return TP_3X;
  if (LEVERAGED_2X.has(symbol)) return TP_2X;
  return TP_STD;
}
function getGridSL(symbol: string): number[] {
  if (LEVERAGED_3X.has(symbol)) return SL_3X;
  if (LEVERAGED_2X.has(symbol)) return SL_2X;
  return SL_STD;
}

// Minimum trades to trust the win rate — lower for thin-history tickers.
function minTrades(symbol: string): number {
  return THIN_HISTORY.has(symbol) ? 5 : 12;
}

interface Candidate { config: TickerConfig; stats: Stats; }

/**
 * Score function. Aggressively rewards WR ≥ 80% and punishes PF < 1.
 * Extra weight on having enough trades for statistical confidence.
 */
function score(stats: Stats): number {
  if (stats.profitFactor <= 1.0 || stats.expectancy <= 0) return -1;
  // Quadratic boost for crossing the 80% threshold
  const wrBoost = stats.winRate >= 80 ? stats.winRate * 1.5 : stats.winRate;
  return wrBoost * Math.log2(stats.trades + 2) * Math.min(stats.profitFactor, 4);
}

function optimize(symbol: string, name: string, candles: RawCandle[]): Candidate | null {
  const MIN = minTrades(symbol);
  const tpGrid = getGridTP(symbol);
  const slGrid = getGridSL(symbol);
  const candidates: Candidate[] = [];

  for (const rsiPeriod of RSI_PERIODS)
    for (const oversoldLevel of OVERSOLD)
      for (const d of BIG_DELTAS) {
        const bigDipperLevel = Math.max(26, oversoldLevel - d);
        for (const takeProfitPct of tpGrid)
          for (const stopLossPct of slGrid) {
            const config: TickerConfig = {
              rsiPeriod, oversoldLevel, bigDipperLevel,
              takeProfitPct, stopLossPct, name,
            };
            const stats = statsFor(candles, config);
            if (stats.trades < MIN) continue;
            candidates.push({ config, stats });
          }
      }

  if (candidates.length === 0) return null;

  // Sort by score descending
  candidates.sort((a, b) => score(b.stats) - score(a.stats));
  return candidates[0];
}

// ─── Fetch mode ────────────────────────────────────────────────────────────────
async function fetchOnly(symbols: string[]) {
  const cap = Number(process.env.MAX_FETCH ?? 15);
  let fetched = 0;
  for (const symbol of symbols) {
    if (existsSync(cacheFile(symbol))) continue;
    if (fetched >= cap) break;
    fetched++;
    process.stdout.write(`  fetch ${symbol.padEnd(6)} `);
    try {
      const bars = await loadBars(symbol);
      console.log(`${bars.length} bars cached`);
    } catch (e) {
      console.log(`FAILED: ${(e as Error).message}`);
    }
  }
  const remaining = symbols.filter((s) => !existsSync(cacheFile(s)));
  console.log(`\n${symbols.length - remaining.length}/${symbols.length} cached.`);
  if (remaining.length) console.log(`Still missing: ${remaining.join(", ")}`);
}

// ─── Optimize mode ─────────────────────────────────────────────────────────────
async function optimizeAll(symbols: string[], names: Record<string, string>) {
  console.log(`Optimizing ${symbols.length} tickers over ${LOOKBACK_MONTHS}mo...\n`);
  const results: Record<string, { config: TickerConfig; stats: Stats }> = {};

  for (const symbol of symbols) {
    if (!existsSync(cacheFile(symbol))) continue;
    process.stdout.write(`  ${symbol.padEnd(6)} `);
    let candles: RawCandle[];
    try {
      candles = await loadBars(symbol);
    } catch (e) {
      console.log(`load failed: ${(e as Error).message}`);
      continue;
    }
    if (candles.length < 30) { console.log(`only ${candles.length} bars — skipped`); continue; }

    const best = optimize(symbol, names[symbol] ?? symbol, candles);
    if (!best) { console.log(`${candles.length} bars, no qualifying config`); continue; }

    results[symbol] = { config: best.config, stats: best.stats };
    const s = best.stats, c = best.config;
    const bdWR = s.bigTrades > 0 ? `BD ${s.bigWR.toFixed(0)}%/${s.bigTrades}` : "BD -";
    const ldWR = s.littleTrades > 0 ? `LD ${s.littleWR.toFixed(0)}%/${s.littleTrades}` : "LD -";
    console.log(
      `${String(candles.length).padStart(5)} bars | ` +
      `WR ${s.winRate.toFixed(1).padStart(5)}% | ${String(s.trades).padStart(3)} trades | ` +
      `${bdWR} | ${ldWR} | PF ${s.profitFactor.toFixed(2)} | exp ${s.expectancy.toFixed(2)}% | ` +
      `rsi${c.rsiPeriod} os${c.oversoldLevel} bd${c.bigDipperLevel} tp${c.takeProfitPct} sl${c.stopLossPct}`,
    );
  }

  writeFileSync(OUT_FILE, JSON.stringify(results, null, 2));

  const all = Object.values(results);
  const avgWR = all.reduce((a, r) => a + r.stats.winRate, 0) / (all.length || 1);
  const above80 = all.filter((r) => r.stats.winRate >= 80).length;
  const above75 = all.filter((r) => r.stats.winRate >= 75).length;
  const totalTrades = all.reduce((a, r) => a + r.stats.trades, 0);
  console.log(`\n─── Summary ───────────────────────────────────────────────`);
  console.log(`Tickers optimized: ${all.length}`);
  console.log(`Average win rate:  ${avgWR.toFixed(1)}%`);
  console.log(`≥80% WR:  ${above80}/${all.length} tickers`);
  console.log(`≥75% WR:  ${above75}/${all.length} tickers`);
  console.log(`Total trades (2yr): ${totalTrades}`);
  console.log(`Output: ${OUT_FILE}`);
}

// ─── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const symbols = Object.keys(TICKER_CONFIGS);
  const names = Object.fromEntries(
    Object.entries(TICKER_CONFIGS).map(([s, c]) => [s, c.name]),
  );

  const mode = process.env.MODE ?? "all";
  if (mode === "fetch") {
    console.log("=== Fetching bar data ===");
    await fetchOnly(symbols);
  } else if (mode === "opt") {
    console.log("=== Running optimizer ===");
    await optimizeAll(symbols, names);
  } else {
    console.log("=== Fetching missing bars ===");
    await fetchOnly(symbols);
    console.log("\n=== Running optimizer ===");
    await optimizeAll(symbols, names);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
