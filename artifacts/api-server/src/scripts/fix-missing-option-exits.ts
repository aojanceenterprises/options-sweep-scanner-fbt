/**
 * One-time script: backfill optionExitPrice for the small number of won live
 * signals that closed before Polygon had intraday option data (e.g. at 9:30 AM ET)
 * but now have the historical price available.
 *
 * Run: pnpm --filter @workspace/api-server exec tsx src/scripts/fix-missing-option-exits.ts
 */
import { eq, and, ne, isNull, isNotNull } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { fetchRealOptionExitPrice } from "../lib/options";

async function main() {
  const rows = await db
    .select()
    .from(signalsTable)
    .where(
      and(
        eq(signalsTable.status, "won"),
        ne(signalsTable.source, "backtest"),
        isNotNull(signalsTable.optionStrike),
        isNotNull(signalsTable.optionExpiry),
        isNotNull(signalsTable.optionEntryPrice),
        isNull(signalsTable.optionExitPrice)
      )
    );

  console.log(`Found ${rows.length} won trades missing option exit price`);
  if (rows.length === 0) {
    console.log("Nothing to fix.");
    return;
  }

  let fixed = 0;
  let unavailable = 0;

  for (const row of rows) {
    process.stdout.write(`  ${row.symbol} (closed ${row.exitTime?.toISOString().slice(0, 10)}) ... `);
    try {
      const exitPrice = await fetchRealOptionExitPrice(
        {
          symbol: row.symbol,
          optionStrike: row.optionStrike!,
          optionExpiry: row.optionExpiry!,
          optionIv: row.optionIv,
          optionEntryPrice: row.optionEntryPrice,
        },
        row.exitTime ?? new Date()
      );

      if (exitPrice != null && exitPrice > 0) {
        await db
          .update(signalsTable)
          .set({ optionExitPrice: exitPrice })
          .where(eq(signalsTable.id, row.id));
        console.log(`fixed → $${exitPrice.toFixed(2)}`);
        fixed++;
      } else {
        console.log("unavailable (Polygon has no historical price)");
        unavailable++;
      }
    } catch (err) {
      console.log(`error: ${err}`);
    }
  }

  console.log(`\nDone. Fixed: ${fixed}, still unavailable: ${unavailable}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
