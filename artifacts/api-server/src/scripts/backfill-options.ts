/**
 * Backfill the LOCKED standard option contract on signal rows that predate the
 * fire-time persistence (legacy live rows + all backtest rows). The contract is
 * derived deterministically from the signal's OWN entry via the shared
 * `deriveStandardOptionMeta` helper: strike = ATM at entry price, expiry = the
 * monthly expiry anchored to the entry DATE (so it never drifts), iv from the
 * per-ticker volatility map, and the entry option price from Black-Scholes at
 * entry. Once stored, every view (signal card + ticker detail) renders the exact
 * same contract via buildStandardOptionView — no recompute, no drift.
 *
 * Idempotent: only touches rows where optionStrike/optionExpiry is missing.
 *
 * Run: pnpm --filter @workspace/api-server exec tsx src/scripts/backfill-options.ts
 */
import { eq, isNull, or } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { deriveStandardOptionMeta } from "../lib/options";

async function main() {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(
      or(
        isNull(signalsTable.optionStrike),
        isNull(signalsTable.optionExpiry),
        isNull(signalsTable.optionEntryPrice)
      )
    );

  console.log(`Found ${rows.length} signal(s) without a locked contract. Backfilling...`);

  let updated = 0;
  let skipped = 0;

  for (const s of rows) {
    const meta = deriveStandardOptionMeta(
      s.symbol,
      s.entryPrice,
      s.entryTime,
      s.optionEntryPrice,
      s.optionIv
    );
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

  console.log(`Backfill complete: ${updated} updated, ${skipped} skipped (no usable entry).`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
