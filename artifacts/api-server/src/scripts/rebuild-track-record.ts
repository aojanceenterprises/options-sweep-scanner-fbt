/**
 * Rebuild the ENTIRE signal track record (live + backtest) from the current
 * optimized configs in tickers.ts using the cached 24mo real bars.
 *
 * Guarantees every trade — past and present — reflects exactly the strategy we
 * run today. No stale params, no synthetic seeds, no orphaned tickers.
 *
 *   - Recent trades (entry within LIVE_WINDOW_DAYS) → source = "live"
 *   - Older completed trades                        → source = "backtest"
 *   - Still-open position per ticker                → source = "live", active
 *
 * Live and backtest windows do NOT overlap, so the merged ticker history is a
 * single continuous, consistent record.
 *
 * Run: pnpm --filter @workspace/api-server exec tsx src/scripts/rebuild-track-record.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { db, signalsTable } from "@workspace/db";
import { notInArray } from "drizzle-orm";
import { runBacktest } from "../lib/strategy";
import { type RawCandle } from "../lib/polygon";
import { WATCHLIST, getTickerConfig, calculateTier, NO_SEED_TICKERS } from "../lib/tickers";

const ROOT = "/home/runner/workspace";
const CACHE_DIR = join(ROOT, ".local/state/bdt-bars");
const LIVE_WINDOW_DAYS = Number(process.env.LIVE_WINDOW_DAYS ?? "30");

interface BarsFile { symbol: string; from: string; to: string; bars: RawCandle[]; }

function loadCached(symbol: string): RawCandle[] | null {
  const file = join(CACHE_DIR, `${symbol}.json`);
  if (!existsSync(file)) return null;
  const parsed = JSON.parse(readFileSync(file, "utf8")) as BarsFile;
  return parsed.bars.map((b) => ({ ...b, time: new Date(b.time) }));
}

type Row = typeof signalsTable.$inferInsert;

async function main() {
  const cutoff = new Date(Date.now() - LIVE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  console.log(`Rebuilding track record for ${WATCHLIST.length} tickers (live window: last ${LIVE_WINDOW_DAYS} days, cutoff ${cutoff.toISOString().slice(0, 10)})\n`);

  const rows: Row[] = [];
  let liveCount = 0, backtestCount = 0, activeCount = 0;
  let liveWins = 0, liveTrades = 0, btWins = 0, btTrades = 0;

  for (const symbol of WATCHLIST) {
    if (NO_SEED_TICKERS.has(symbol)) {
      console.log(`  ${symbol.padEnd(6)} SKIP (no-seed: forward-only, no trustworthy history)`);
      continue;
    }
    const config = getTickerConfig(symbol);
    const candles = loadCached(symbol);
    if (!candles || candles.length < config.rsiPeriod + 2) {
      console.log(`  ${symbol.padEnd(6)} SKIP (no cache or too few bars)`);
      continue;
    }

    const all = runBacktest(candles, config);
    const completed = all.filter((s) => s.status === "won" || s.status === "lost");
    const pending = all.find((s) => s.status === "pending");

    // Tier from full completed history for this ticker
    const wins = completed.filter((s) => s.status === "won").length;
    const wr = completed.length ? (wins / completed.length) * 100 : 0;
    const { tier, tierName } = calculateTier(wr, completed.length);

    for (const s of completed) {
      const isLive = s.entryTime >= cutoff;
      rows.push({
        id: randomUUID(),
        symbol,
        entryPrice: s.entryPrice,
        stopLoss: s.stopLoss,
        takeProfit: s.takeProfit,
        entryTime: s.entryTime,
        exitTime: s.exitTime ?? undefined,
        exitPrice: s.exitPrice ?? undefined,
        status: s.status,
        pnlPercent: s.pnlPercent ?? undefined,
        rsiAtEntry: s.rsiAtEntry,
        tier,
        tierName,
        source: isLive ? "live" : "backtest",
        signalType: s.signalType ?? undefined,
      });
      if (isLive) { liveCount++; liveTrades++; if (s.status === "won") liveWins++; }
      else { backtestCount++; btTrades++; if (s.status === "won") btWins++; }
    }

    // Open position → active live signal, with a recent candle snapshot for the chart
    if (pending) {
      const last = candles[candles.length - 1];
      const snapshot = candles.slice(-150).map((c) => ({
        t: c.time.toISOString(), o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume,
      }));
      rows.push({
        id: `${symbol}_${pending.entryTime.getTime()}`,
        symbol,
        entryPrice: pending.entryPrice,
        stopLoss: pending.stopLoss,
        takeProfit: pending.takeProfit,
        entryTime: pending.entryTime,
        status: "active",
        rsiAtEntry: pending.rsiAtEntry,
        tier,
        tierName,
        currentPrice: last.close,
        candleSnapshot: JSON.stringify(snapshot),
        source: "live",
        signalType: pending.signalType ?? undefined,
      });
      activeCount++;
    }

    console.log(`  ${symbol.padEnd(6)} ${String(completed.length).padStart(3)} done | WR ${wr.toFixed(1).padStart(5)}% | tier ${tier} (${tierName})${pending ? " | + OPEN" : ""}`);
  }

  console.log(`\nWriting ${rows.length} signals (transaction)...`);
  const noSeed = [...NO_SEED_TICKERS];
  await db.transaction(async (tx) => {
    // Wipe only the tickers we regenerate. No-seed tickers (e.g. SPCX) keep their
    // real, live-accumulated history — never recomputed, never erased.
    if (noSeed.length > 0) {
      await tx.delete(signalsTable).where(notInArray(signalsTable.symbol, noSeed));
    } else {
      await tx.delete(signalsTable);
    }
    for (let i = 0; i < rows.length; i += 500) {
      await tx.insert(signalsTable).values(rows.slice(i, i + 500));
    }
  });

  const liveWR = liveTrades ? ((liveWins / liveTrades) * 100).toFixed(1) : "0.0";
  const btWR = btTrades ? ((btWins / btTrades) * 100).toFixed(1) : "0.0";
  console.log(`\n✓ Rebuilt.`);
  console.log(`  LIVE completed:     ${liveCount} (WR ${liveWR}%)`);
  console.log(`  LIVE active (open): ${activeCount}`);
  console.log(`  BACKTEST completed: ${backtestCount} (WR ${btWR}%)`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
