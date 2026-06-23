/**
 * One-off audit: compare every ACTIVE live signal against the CURRENT strategy
 * (tickers.ts) and current market data. Read-only — prints a drift report, makes
 * no DB writes. Run: pnpm --filter @workspace/api-server exec tsx src/scripts/audit-live-signals.ts
 */
import { eq, ne, and } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import { WATCHLIST, getTickerConfig } from "../lib/tickers";
import { fetch30mBars } from "../lib/polygon";
import { detectCurrentSignal } from "../lib/strategy";

const round = (n: number) => Math.round(n * 100) / 100;

async function main() {
  const active = await db
    .select()
    .from(signalsTable)
    .where(and(eq(signalsTable.status, "active"), ne(signalsTable.source, "backtest")));

  console.log(`\n${active.length} active live signals\n`);

  const orphans: string[] = [];
  const slMismatch: string[] = [];
  const tpMismatch: string[] = [];
  const noLongerSignal: string[] = [];
  const detectErr: string[] = [];

  const header = ["SYM", "inWL", "storedSL%", "cfgSL%", "storedTP%", "cfgTP%", "stillSignal?", "freshSL%", "freshType", "drift"];
  const rows: string[][] = [];

  for (const s of active) {
    const inWL = WATCHLIST.includes(s.symbol);
    const cfg = getTickerConfig(s.symbol);
    const storedSL = round(((s.entryPrice - s.stopLoss) / s.entryPrice) * 100);
    const storedTP = round(((s.takeProfit - s.entryPrice) / s.entryPrice) * 100);
    const slOff = Math.abs(storedSL - cfg.stopLossPct) > 0.05;
    const tpOff = Math.abs(storedTP - cfg.takeProfitPct) > 0.05;

    if (!inWL) orphans.push(s.symbol);
    if (inWL && slOff) slMismatch.push(s.symbol);
    if (inWL && tpOff) tpMismatch.push(s.symbol);

    let still = "?";
    let freshSL = "?";
    let freshType = "?";
    try {
      const candles = await fetch30mBars(s.symbol, 150);
      if (candles.length >= cfg.rsiPeriod + 2) {
        const d = detectCurrentSignal(candles, cfg);
        still = d.isSignal ? "YES" : "no";
        if (d.isSignal) {
          freshSL = String(round(((d.entryPrice - d.stopLoss) / d.entryPrice) * 100));
          freshType = d.signalType ?? "-";
        } else {
          noLongerSignal.push(s.symbol);
        }
      } else {
        still = "fewbars";
      }
    } catch {
      detectErr.push(s.symbol);
      still = "ERR";
    }

    const drift = [!inWL ? "ORPHAN" : "", slOff ? "SLoff" : "", tpOff ? "TPoff" : ""].filter(Boolean).join("+") || "ok";
    rows.push([
      s.symbol, inWL ? "y" : "N",
      String(storedSL), String(cfg.stopLossPct),
      String(storedTP), String(cfg.takeProfitPct),
      still, freshSL, freshType, drift,
    ]);
  }

  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const fmt = (r: string[]) => r.map((c, i) => c.padEnd(widths[i])).join("  ");
  console.log(fmt(header));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  for (const r of rows) console.log(fmt(r));

  console.log("\n── Summary ──────────────────────────────");
  console.log(`Orphans (symbol not in current watchlist): ${orphans.length}  ${orphans.join(", ")}`);
  console.log(`Stop-loss % differs from current config:   ${slMismatch.length}  ${slMismatch.join(", ")}`);
  console.log(`Take-profit % differs from current config: ${tpMismatch.length}  ${tpMismatch.join(", ")}`);
  console.log(`No longer a valid signal under current cfg: ${noLongerSignal.length}  ${noLongerSignal.join(", ")}`);
  console.log(`Detect errors (network/data):              ${detectErr.length}  ${detectErr.join(", ")}`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
