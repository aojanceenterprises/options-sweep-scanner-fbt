/**
 * Deep per-ticker backtest optimizer for B.D.T.
 *
 * Imports the REAL runBacktest so tuned params exactly match production behavior.
 * Fetches full multi-year 30m history (paginated), caches it to disk, then grid
 * searches each ticker for the best (rsiPeriod, oversoldLevel, bigDipperLevel, TP, SL).
 *
 * Run:  pnpm --filter @workspace/scripts exec tsx artifacts/api-server/src/scripts/optimize.ts
 * Env:  LOOKBACK_MONTHS (default 24), REFETCH=1 to ignore cache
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

// Extra tickers to evaluate/add (high-liquidity dip names missing from the list).
const EXTRA_TICKERS: Record<string, string> = {
  MSFT:  "Microsoft Corp.",
  GOOGL: "Alphabet Inc.",
  AMZN:  "Amazon.com Inc.",
  AMD:   "Advanced Micro Devices",
  NFLX:  "Netflix Inc.",
  COIN:  "Coinbase Global",
};

interface BarsFile { symbol: string; from: string; to: string; bars: RawCandle[]; }

function dateStr(d: Date) { return d.toISOString().slice(0, 10); }

async function loadBars(symbol: string): Promise<RawCandle[]> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = join(CACHE_DIR, `${symbol}.json`);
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
  avgWinPct: number; avgLossPct: number; profitFactor: number; expectancy: number;
}

function statsFor(candles: RawCandle[], config: TickerConfig): Stats & { bigTrades: number; bigWins: number; littleTrades: number } {
  const signals = runBacktest(candles, config).filter((s) => s.status !== "pending");
  const wins = signals.filter((s) => s.status === "won");
  const losses = signals.filter((s) => s.status === "lost");
  const totalWin = wins.reduce((a, s) => a + (s.pnlPercent ?? 0), 0);
  const totalLoss = Math.abs(losses.reduce((a, s) => a + (s.pnlPercent ?? 0), 0));
  const n = signals.length;
  const winRate = n ? (wins.length / n) * 100 : 0;
  const avgWinPct = wins.length ? totalWin / wins.length : 0;
  const avgLossPct = losses.length ? -totalLoss / losses.length : 0;
  const profitFactor = totalLoss > 0 ? totalWin / totalLoss : totalWin > 0 ? 99 : 0;
  const expectancy = n ? (totalWin - totalLoss) / n : 0;
  const big = signals.filter((s) => s.signalType === "big");
  return {
    trades: n, wins: wins.length, losses: losses.length, winRate,
    avgWinPct, avgLossPct, profitFactor, expectancy,
    bigTrades: big.length, bigWins: big.filter((s) => s.status === "won").length,
    littleTrades: signals.filter((s) => s.signalType === "little").length,
  };
}

// ─── Grid ─────────────────────────────────────────────────────────────────────
const RSI_PERIODS = [14, 36];
const OVERSOLD = [40, 42, 44, 46, 48, 50];
const BIG_DELTAS = [5, 7, 9];          // bigDipperLevel = oversold - delta
const TP = [2, 2.5, 3, 4, 5];
const SL = [5, 7, 8, 10, 12];
const MIN_TRADES = 20;                  // need enough samples to trust the win rate

interface Candidate { config: TickerConfig; stats: ReturnType<typeof statsFor>; }

function optimize(symbol: string, name: string, candles: RawCandle[]): Candidate | null {
  const candidates: Candidate[] = [];
  for (const rsiPeriod of RSI_PERIODS)
    for (const oversoldLevel of OVERSOLD)
      for (const d of BIG_DELTAS) {
        const bigDipperLevel = Math.max(28, oversoldLevel - d);
        for (const takeProfitPct of TP)
          for (const stopLossPct of SL) {
            const config: TickerConfig = { rsiPeriod, oversoldLevel, bigDipperLevel, takeProfitPct, stopLossPct, name };
            const stats = statsFor(candles, config);
            if (stats.trades < MIN_TRADES) continue;
            candidates.push({ config, stats });
          }
      }
  if (candidates.length === 0) return null;

  // Tiered selection: prefer strong expectancy guardrail, then maximize win rate.
  const pick = (pfFloor: number) =>
    candidates
      .filter((c) => c.stats.profitFactor >= pfFloor && c.stats.expectancy > 0)
      .sort((a, b) =>
        b.stats.winRate - a.stats.winRate ||
        b.stats.profitFactor - a.stats.profitFactor ||
        b.stats.trades - a.stats.trades,
      )[0];

  return pick(2.0) ?? pick(1.5) ?? pick(1.2) ?? pick(1.0) ??
    candidates.sort((a, b) => b.stats.winRate - a.stats.winRate)[0];
}

function cacheFile(symbol: string) { return join(CACHE_DIR, `${symbol}.json`); }

// Fetch mode: cache up to MAX_FETCH uncached tickers, then exit. Resumable + foreground-safe.
async function fetchOnly(symbols: string[]) {
  const cap = Number(process.env.MAX_FETCH ?? 8);
  let fetched = 0;
  for (const symbol of symbols) {
    if (existsSync(cacheFile(symbol))) continue;
    if (fetched >= cap) break;
    fetched++;
    process.stdout.write(`fetch ${symbol.padEnd(6)} `);
    try {
      const bars = await loadBars(symbol);
      console.log(`${bars.length} bars cached`);
    } catch (e) {
      console.log(`FAILED: ${(e as Error).message}`);
    }
  }
  const remaining = symbols.filter((s) => !existsSync(cacheFile(s)));
  console.log(`\n${symbols.length - remaining.length}/${symbols.length} cached. Remaining: ${remaining.join(", ") || "none"}`);
}

async function main() {
  const symbols = [...Object.keys(TICKER_CONFIGS), ...Object.keys(EXTRA_TICKERS)];
  const names: Record<string, string> = {
    ...Object.fromEntries(Object.entries(TICKER_CONFIGS).map(([s, c]) => [s, c.name])),
    ...EXTRA_TICKERS,
  };

  if (process.env.MODE === "fetch") {
    await fetchOnly(symbols);
    return;
  }

  console.log(`Optimizing ${symbols.length} tickers over ${LOOKBACK_MONTHS} months (cached only)...\n`);
  const results: Record<string, { config: TickerConfig; stats: ReturnType<typeof statsFor> }> = {};

  for (const symbol of symbols) {
    if (!existsSync(cacheFile(symbol))) continue; // optimize only what's cached
    process.stdout.write(`${symbol.padEnd(6)} `);
    let candles: RawCandle[];
    try {
      candles = await loadBars(symbol);
    } catch (e) {
      console.log(`load failed: ${(e as Error).message}`);
      continue;
    }
    if (candles.length < 100) { console.log(`only ${candles.length} bars — skipped`); continue; }

    const best = optimize(symbol, names[symbol], candles);
    if (!best) { console.log(`${candles.length} bars, no qualifying config`); continue; }

    results[symbol] = { config: best.config, stats: best.stats };
    const s = best.stats, c = best.config;
    console.log(
      `${String(candles.length).padStart(5)} bars | ` +
      `WR ${s.winRate.toFixed(1).padStart(5)}% | ${String(s.trades).padStart(3)} trades ` +
      `(big ${s.bigTrades}/lil ${s.littleTrades}) | PF ${s.profitFactor.toFixed(2)} | ` +
      `exp ${s.expectancy.toFixed(2)}% | rsi${c.rsiPeriod} os${c.oversoldLevel} bd${c.bigDipperLevel} ` +
      `tp${c.takeProfitPct} sl${c.stopLossPct}`,
    );
  }

  writeFileSync(OUT_FILE, JSON.stringify(results, null, 2));
  console.log(`\nWrote ${Object.keys(results).length} configs → ${OUT_FILE}`);

  // Summary
  const all = Object.values(results);
  const avgWR = all.reduce((a, r) => a + r.stats.winRate, 0) / all.length;
  const above80 = all.filter((r) => r.stats.winRate >= 80).length;
  const totalTrades = all.reduce((a, r) => a + r.stats.trades, 0);
  console.log(`\nAvg win rate: ${avgWR.toFixed(1)}% | ${above80}/${all.length} tickers ≥80% | ${totalTrades} total trades`);
}

main().catch((e) => { console.error(e); process.exit(1); });
