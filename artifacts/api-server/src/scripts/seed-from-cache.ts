/**
 * Re-seed the DB with backtest signals using the SAME cached 24mo bars the
 * optimizer used. Avoids a slow live Polygon refetch and guarantees the
 * persisted dashboard trades match the tuned configs exactly.
 *
 * Run: pnpm --filter @workspace/api-server exec tsx src/scripts/seed-from-cache.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { runBacktest } from "../lib/strategy";
import { type RawCandle } from "../lib/polygon";
import { WATCHLIST, getTickerConfig, calculateTier } from "../lib/tickers";

const ROOT = "/home/runner/workspace";
const CACHE_DIR = join(ROOT, ".local/state/bdt-bars");

interface BarsFile { symbol: string; from: string; to: string; bars: RawCandle[]; }

function loadCached(symbol: string): RawCandle[] | null {
  const file = join(CACHE_DIR, `${symbol}.json`);
  if (!existsSync(file)) return null;
  const parsed = JSON.parse(readFileSync(file, "utf8")) as BarsFile;
  return parsed.bars.map((b) => ({ ...b, time: new Date(b.time) }));
}

async function main() {
  console.log(`Re-seeding ${WATCHLIST.length} tickers from cached bars...`);
  await db.delete(signalsTable).where(eq(signalsTable.source, "backtest"));

  let seededCount = 0;
  let totalWins = 0;
  let totalTrades = 0;

  for (const symbol of WATCHLIST) {
    const config = getTickerConfig(symbol);
    const candles = loadCached(symbol);
    if (!candles || candles.length < config.rsiPeriod + 2) {
      console.log(`  ${symbol.padEnd(6)} SKIP (no cache or too few bars)`);
      continue;
    }

    const completed = runBacktest(candles, config).filter((s) => s.status !== "pending");
    if (completed.length === 0) {
      console.log(`  ${symbol.padEnd(6)} SKIP (0 completed trades)`);
      continue;
    }

    // Compute win rate for tier calculation
    const wins = completed.filter((s) => s.status === "won").length;
    const wr = completed.length ? (wins / completed.length) * 100 : 0;
    const { tier, tierName } = calculateTier(wr, completed.length);

    for (const signal of completed) {
      await db.insert(signalsTable).values({
        id: randomUUID(),
        symbol,
        entryPrice: signal.entryPrice,
        stopLoss: signal.stopLoss,
        takeProfit: signal.takeProfit,
        entryTime: signal.entryTime,
        exitTime: signal.exitTime ?? undefined,
        exitPrice: signal.exitPrice ?? undefined,
        status: signal.status,
        pnlPercent: signal.pnlPercent ?? undefined,
        rsiAtEntry: signal.rsiAtEntry,
        tier,
        tierName,
        source: "backtest",
        signalType: signal.signalType ?? undefined,
      });
    }

    const wrStr = wr.toFixed(1);
    const bigCount = completed.filter((s) => s.signalType === "big").length;
    const litCount = completed.filter((s) => s.signalType === "little").length;
    seededCount += completed.length;
    totalWins += wins;
    totalTrades += completed.length;
    console.log(
      `  ${symbol.padEnd(6)} ${String(completed.length).padStart(3)} trades | WR ${wrStr}% | BD ${bigCount} / LD ${litCount} | tier ${tier} (${tierName})`,
    );
  }

  const avgWR = totalTrades ? ((totalWins / totalTrades) * 100).toFixed(1) : "0.0";
  console.log(`\nSeeded ${seededCount} backtest signals across ${WATCHLIST.length} tickers | overall WR ${avgWR}%`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
