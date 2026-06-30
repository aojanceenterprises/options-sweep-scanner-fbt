/**
 * Lock the standard option contract on signal rows using REAL Polygon prices.
 *
 * Black-Scholes has been removed entirely. Every option PRICE on every row is a
 * real Polygon trade or it is left null ("unavailable") — NEVER a guess.
 *
 * LIVE rows (source != 'backtest'):
 *   Re-locked to REAL Polygon prices (FORCE — overwrites any earlier estimate). The
 *   contract is entry-anchored (strike = ATM at entry price, expiry = the monthly
 *   expiry anchored to the entry DATE) so it never drifts, and the entry PRICE is the
 *   real 30-min option bar at the entry moment. If Polygon has NO trade for the
 *   contract, the entry is null and dataSource is 'unavailable'. Closed live rows also
 *   get optionExitPrice = the real option price at the exit moment (null if none).
 *
 * BACKTEST rows:
 *   Also REAL-priced now (entry + exit) via Polygon historical aggregates. Idempotent:
 *   rows already at optionDataSource='polygon' are skipped, so re-runs are cheap. A
 *   concurrency pool keeps the Polygon rate limit happy. Rows Polygon can't price are
 *   marked 'unavailable' (null prices) — the UI hides them rather than show a guess.
 *
 * Run (both):     pnpm --filter @workspace/api-server exec tsx src/scripts/backfill-options.ts
 * Run (one side): pnpm --filter @workspace/api-server exec tsx src/scripts/backfill-options.ts backtest
 *                 pnpm --filter @workspace/api-server exec tsx src/scripts/backfill-options.ts live
 */
import { eq, isNull, or, ne, and } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { lockRealOptionMeta, fetchRealOptionExitPrice } from "../lib/options";

// Run an async worker over items with a bounded concurrency pool.
async function runPool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let idx = 0;
  async function next(): Promise<void> {
    const i = idx++;
    if (i >= items.length) return;
    await worker(items[i]);
    return next();
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => next())
  );
}

async function backfillLive() {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(ne(signalsTable.source, "backtest"));

  console.log(`[live] ${rows.length} live signal(s) → re-locking to REAL Polygon prices...`);
  let updated = 0;
  let realLocked = 0;
  let unavailable = 0;
  let exitLocked = 0;
  let skipped = 0;

  for (const s of rows) {
    const meta = await lockRealOptionMeta(s.symbol, s.entryPrice, s.entryTime, s.optionIv);
    // Skip only if we can't even determine the contract (strike/expiry). A row with a
    // valid contract but no real Polygon price is STILL updated — to clear any old
    // estimate and mark it 'unavailable'.
    if (!meta || meta.optionStrike == null || !meta.optionExpiry) {
      skipped++;
      continue;
    }

    const isClosed = (s.status === "won" || s.status === "lost") && !!s.exitTime;
    // Closed rows: lock the REAL exit price (null if Polygon has none — never guessed).
    let optionExitPrice: number | null = null;
    if (isClosed) {
      optionExitPrice = await fetchRealOptionExitPrice(meta, s.exitTime!);
      if (optionExitPrice != null) exitLocked++;
    }

    if (meta.optionDataSource === "polygon") realLocked++;
    else unavailable++;

    await db
      .update(signalsTable)
      .set({
        optionStrike: meta.optionStrike,
        optionExpiry: meta.optionExpiry,
        optionIv: meta.optionIv,
        optionEntryPrice: meta.optionEntryPrice, // real price or null — never Black-Scholes
        optionContract: meta.optionContract,
        optionDataSource: meta.optionDataSource, // 'polygon' | 'unavailable'
        optionSpreadQuality: meta.optionSpreadQuality,
        // Always write exit for closed rows (real or null) so stale values are cleared.
        ...(isClosed ? { optionExitPrice } : {}),
      })
      .where(eq(signalsTable.id, s.id));
    updated++;
  }

  console.log(
    `[live] done: ${updated} re-locked (${realLocked} real, ${unavailable} unavailable), ` +
    `${exitLocked} exit prices locked, ${skipped} skipped (no contract).`
  );
}

async function backfillBacktest() {
  // Only rows not already real-priced (idempotent — re-runs are cheap).
  const rows = await db
    .select()
    .from(signalsTable)
    .where(
      and(
        eq(signalsTable.source, "backtest"),
        or(
          isNull(signalsTable.optionDataSource),
          ne(signalsTable.optionDataSource, "polygon")
        )
      )
    );

  console.log(`[backtest] ${rows.length} sim row(s) → REAL-pricing via Polygon (entry + exit)...`);
  let updated = 0;
  let realLocked = 0;
  let unavailable = 0;
  let exitLocked = 0;
  let skipped = 0;
  let done = 0;

  // Concurrency kept low: polygonGet now backs off on 429, but a gentle pool keeps the
  // overall run from spending most of its time in rate-limit backoff.
  await runPool(rows, 3, async (s) => {
    const meta = await lockRealOptionMeta(s.symbol, s.entryPrice, s.entryTime, s.optionIv);
    if (!meta || meta.optionStrike == null || !meta.optionExpiry) {
      skipped++;
    } else {
      // Backtest rows are completed trades → lock the REAL exit price too.
      const isClosed = (s.status === "won" || s.status === "lost") && !!s.exitTime;
      let optionExitPrice: number | null = null;
      if (isClosed) {
        optionExitPrice = await fetchRealOptionExitPrice(meta, s.exitTime!);
        if (optionExitPrice != null) exitLocked++;
      }

      if (meta.optionDataSource === "polygon") realLocked++;
      else unavailable++;

      await db
        .update(signalsTable)
        .set({
          optionStrike: meta.optionStrike,
          optionExpiry: meta.optionExpiry,
          optionIv: meta.optionIv,
          optionEntryPrice: meta.optionEntryPrice, // real price or null — never Black-Scholes
          optionContract: meta.optionContract,
          optionDataSource: meta.optionDataSource, // 'polygon' | 'unavailable'
          optionSpreadQuality: meta.optionSpreadQuality,
          ...(isClosed ? { optionExitPrice } : {}),
        })
        .where(eq(signalsTable.id, s.id));
      updated++;
    }

    if (++done % 200 === 0) {
      console.log(`[backtest] ${done}/${rows.length} processed (${realLocked} real, ${unavailable} unavailable)...`);
    }
  });

  console.log(
    `[backtest] done: ${updated} updated (${realLocked} real, ${unavailable} unavailable), ` +
    `${exitLocked} exit prices locked, ${skipped} skipped (no contract).`
  );
}

async function main() {
  const which = process.argv[2];
  if (which === "backtest") {
    await backfillBacktest();
  } else if (which === "live") {
    await backfillLive();
  } else {
    await backfillLive();
    await backfillBacktest();
  }
  console.log("Backfill complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
