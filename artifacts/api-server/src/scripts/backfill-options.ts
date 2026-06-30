/**
 * Lock the standard option contract on signal rows.
 *
 * LIVE rows (source != 'backtest'):
 *   Re-locked to REAL Polygon prices (FORCE — overwrites any earlier Black-Scholes
 *   estimate). The contract is entry-anchored (strike = ATM at entry price, expiry =
 *   the monthly expiry anchored to the entry DATE) so it never drifts, and the entry
 *   PRICE is the real 30-min option bar at the entry moment. If Polygon has NO trade
 *   for the contract, the entry is set to null and dataSource to 'unavailable' — we
 *   NEVER lock a Black-Scholes guess on a live trade (clears any old estimate). Closed
 *   live rows also get optionExitPrice = the real option price at the exit moment (null
 *   if none). A few hundred rows at most → safe on the Polygon rate limit.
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
