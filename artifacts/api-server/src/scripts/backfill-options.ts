/**
 * Lock the standard option contract on signal rows.
 *
 * LIVE rows (source != 'backtest'):
 *   Re-locked to REAL Polygon prices (FORCE — overwrites any earlier Black-Scholes
 *   estimate). The contract is entry-anchored (strike = ATM at entry price, expiry =
 *   the monthly expiry anchored to the entry DATE) so it never drifts, and the entry
 *   PRICE is the real 30-min option bar at the entry moment (BS only if Polygon has
 *   no trade). Closed live rows also get optionExitPrice = the real option price at
 *   the exit moment. A few hundred rows at most → safe on the Polygon rate limit.
 *
 * BACKTEST rows:
 *   Idempotently BS-derived (only rows missing strike/expiry/entry) — we do NOT spend
 *   thousands of Polygon calls re-pricing historical simulations.
 *
 * Run: pnpm --filter @workspace/api-server exec tsx src/scripts/backfill-options.ts
 */
import { eq, isNull, or, ne, and } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { deriveStandardOptionMeta, lockRealOptionMeta, fetchRealOptionExitPrice } from "../lib/options";

async function backfillLive() {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(ne(signalsTable.source, "backtest"));

  console.log(`[live] ${rows.length} live signal(s) → re-locking to REAL Polygon prices...`);
  let updated = 0;
  let exitLocked = 0;
  let skipped = 0;

  for (const s of rows) {
    const meta = await lockRealOptionMeta(s.symbol, s.entryPrice, s.entryTime, s.optionIv);
    if (!meta?.optionEntryPrice || meta.optionStrike == null || !meta.optionExpiry) {
      skipped++;
      continue;
    }

    let optionExitPrice: number | null = null;
    if ((s.status === "won" || s.status === "lost") && s.exitTime) {
      optionExitPrice = await fetchRealOptionExitPrice(meta, s.exitTime);
      if (optionExitPrice != null) exitLocked++;
    }

    await db
      .update(signalsTable)
      .set({
        optionStrike: meta.optionStrike,
        optionExpiry: meta.optionExpiry,
        optionIv: meta.optionIv,
        optionEntryPrice: meta.optionEntryPrice,
        optionContract: meta.optionContract,
        optionDataSource: meta.optionDataSource,
        optionSpreadQuality: meta.optionSpreadQuality,
        ...(optionExitPrice != null ? { optionExitPrice } : {}),
      })
      .where(eq(signalsTable.id, s.id));
    updated++;
  }

  console.log(`[live] done: ${updated} re-locked, ${exitLocked} exit prices locked, ${skipped} skipped (no usable entry).`);
}

async function backfillBacktest() {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(
      and(
        eq(signalsTable.source, "backtest"),
        or(
          isNull(signalsTable.optionStrike),
          isNull(signalsTable.optionExpiry),
          isNull(signalsTable.optionEntryPrice)
        )
      )
    );

  console.log(`[backtest] ${rows.length} sim row(s) missing a contract → BS-deriving...`);
  let updated = 0;
  let skipped = 0;

  for (const s of rows) {
    const meta = deriveStandardOptionMeta(s.symbol, s.entryPrice, s.entryTime, s.optionEntryPrice, s.optionIv);
    if (!meta) {
      skipped++;
      continue;
    }
    await db
      .update(signalsTable)
      .set({
        optionStrike: meta.optionStrike,
        optionExpiry: meta.optionExpiry,
        optionIv: meta.optionIv,
        optionEntryPrice: meta.optionEntryPrice,
        optionContract: meta.optionContract,
        optionDataSource: meta.optionDataSource,
        optionSpreadQuality: meta.optionSpreadQuality,
      })
      .where(eq(signalsTable.id, s.id));
    updated++;
  }

  console.log(`[backtest] done: ${updated} updated, ${skipped} skipped (no usable entry).`);
}

async function main() {
  await backfillLive();
  await backfillBacktest();
  console.log("Backfill complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
