/**
 * Read-only reconciliation: replay every PROD live signal against REAL Polygon
 * 30m bars using the honest stop-first rule, and report where the stored outcome
 * disagrees with reality (phantom stops, missed exits). Writes a corrected-state
 * JSON for a later guarded prod write. NO DB writes here.
 *
 * Input : .local/state/prod-live-signals.json (exported from prod)
 * Output: .local/state/prod-live-reconciliation.json
 * Run   : pnpm --filter @workspace/api-server exec tsx src/scripts/replay-live-signals.ts
 */
import * as fs from "fs";
import * as path from "path";
import { fetch30mBarsRange } from "../lib/polygon";

const STATE_DIR = "/home/runner/workspace/.local/state";
const IN_PATH = path.join(STATE_DIR, "prod-live-signals.json");
const OUT_PATH = path.join(STATE_DIR, "prod-live-reconciliation.json");

interface Row {
  id: string; symbol: string;
  entry_price: string; stop_loss: string; take_profit: string;
  entry_time: string; exit_time: string; status: string; pnl_percent: string;
}

const parseTs = (s: string) =>
  new Date(s.trim().replace(" ", "T").replace(/\+00$/, "Z"));
const ymd = (d: Date) => d.toISOString().slice(0, 10);

type Outcome = { status: "won" | "lost" | "active"; exitTime: Date | null; exitPrice: number | null; pnl: number | null };

function replay(entryTime: Date, sl: number, tp: number, entry: number, bars: { time: Date; high: number; low: number }[]): Outcome {
  for (const b of bars) {
    if (b.time <= entryTime) continue;
    if (b.low <= 0 || b.high <= 0) continue; // skip malformed bars
    const hitSL = b.low <= sl;
    const hitTP = !hitSL && b.high >= tp;
    if (hitSL || hitTP) {
      const exitPrice = hitTP ? tp : sl;
      return { status: hitTP ? "won" : "lost", exitTime: b.time, exitPrice, pnl: ((exitPrice - entry) / entry) * 100 };
    }
  }
  return { status: "active", exitTime: null, exitPrice: null, pnl: null };
}

async function main() {
  const rows: Row[] = JSON.parse(fs.readFileSync(IN_PATH, "utf8"));
  const today = ymd(new Date());

  // earliest entry per symbol → one fetch per symbol
  const bySym = new Map<string, Row[]>();
  for (const r of rows) {
    (bySym.get(r.symbol) ?? bySym.set(r.symbol, []).get(r.symbol)!).push(r);
  }

  const barsCache = new Map<string, { time: Date; high: number; low: number }[]>();
  const symbols = [...bySym.keys()].sort();
  let n = 0;
  for (const sym of symbols) {
    n++;
    const minEntry = bySym.get(sym)!.reduce((m, r) => Math.min(m, parseTs(r.entry_time).getTime()), Infinity);
    const from = ymd(new Date(minEntry - 24 * 3600 * 1000));
    try {
      const bars = await fetch30mBarsRange(sym, from, today);
      barsCache.set(sym, bars.map((b) => ({ time: b.time, high: b.high, low: b.low })));
      process.stderr.write(`[${n}/${symbols.length}] ${sym}: ${bars.length} bars\n`);
    } catch (e) {
      process.stderr.write(`[${n}/${symbols.length}] ${sym}: FETCH ERROR ${(e as Error).message}\n`);
      barsCache.set(sym, []);
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  const corrections: any[] = [];
  let phantomStops = 0, missedExits = 0, falseWins = 0, statusOk = 0, noBars = 0;

  for (const r of rows) {
    const bars = barsCache.get(r.symbol) ?? [];
    if (bars.length === 0) { noBars++; continue; }
    const entry = parseFloat(r.entry_price);
    const sl = parseFloat(r.stop_loss);
    const tp = parseFloat(r.take_profit);
    const t = replay(parseTs(r.entry_time), sl, tp, entry, bars);

    const changed = t.status !== r.status;
    if (!changed) { statusOk++; continue; }

    let kind = "";
    if (r.status === "lost" && t.status !== "lost") { phantomStops++; kind = "PHANTOM_STOP"; }
    else if (r.status === "won" && t.status !== "won") { falseWins++; kind = "FALSE_WIN"; }
    else if (r.status === "active" && t.status !== "active") { missedExits++; kind = "MISSED_EXIT"; }
    else kind = "OTHER";

    corrections.push({
      id: r.id, symbol: r.symbol, kind,
      stored: { status: r.status, pnl: r.pnl_percent ? parseFloat(r.pnl_percent) : null, exit_time: r.exit_time || null },
      corrected: {
        status: t.status,
        pnl: t.pnl !== null ? Math.round(t.pnl * 100) / 100 : null,
        exitTime: t.exitTime ? t.exitTime.toISOString() : null,
        exitPrice: t.exitPrice !== null ? Math.round(t.exitPrice * 10000) / 10000 : null,
      },
      entry_time: r.entry_time,
    });
  }

  fs.writeFileSync(OUT_PATH, JSON.stringify(corrections, null, 2));

  console.log("\n══════════ RECONCILIATION REPORT ══════════");
  console.log(`Total live signals replayed: ${rows.length}  (no-bars/skipped: ${noBars})`);
  console.log(`Status already correct:      ${statusOk}`);
  console.log(`PHANTOM_STOP (lost→not-lost): ${phantomStops}   ← false losses to reopen/correct`);
  console.log(`MISSED_EXIT  (active→closed): ${missedExits}`);
  console.log(`FALSE_WIN    (won→not-won):   ${falseWins}`);
  console.log("\n── Phantom stops (booked LOST but real bars never hit the stop) ──");
  for (const c of corrections.filter((x) => x.kind === "PHANTOM_STOP")) {
    console.log(
      `${c.symbol.padEnd(6)} stored=${c.stored.status}(${c.stored.pnl}%)  →  real=${c.corrected.status}` +
      (c.corrected.pnl !== null ? `(${c.corrected.pnl}%)` : "") +
      `  storedExit=${(c.stored.exit_time || "").slice(0, 19)}`
    );
  }
  console.log("\n── Missed exits (still 'active' but real bars already resolved) ──");
  for (const c of corrections.filter((x) => x.kind === "MISSED_EXIT")) {
    console.log(`${c.symbol.padEnd(6)} → real=${c.corrected.status}(${c.corrected.pnl}%) at ${(c.corrected.exitTime || "").slice(0, 19)}`);
  }
  if (falseWins > 0) {
    console.log("\n── False wins ──");
    for (const c of corrections.filter((x) => x.kind === "FALSE_WIN")) {
      console.log(`${c.symbol.padEnd(6)} stored=won(${c.stored.pnl}%) → real=${c.corrected.status}`);
    }
  }
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
