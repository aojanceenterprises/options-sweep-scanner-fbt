import { readFileSync } from "fs";
import { runBacktest } from "../lib/strategy.js";

const symbol = process.env.SYMBOL ?? "MSFU";
const raw = JSON.parse(
  readFileSync(`../../.local/state/bdt-bars/${symbol}.json`, "utf8")
);
const candles = Array.isArray(raw) ? raw : raw.bars;

const RSI_PERIODS = [14, 28, 36];
const OVERSOLD = [34, 36, 38, 40, 42, 44, 46, 48, 50, 52];

const is2x = new Set(["TSLL", "AMZU", "MSFU", "NVDL", "AAPU"]);
const is3x = new Set(["TQQQ", "SPXL", "SOXL"]);

const TP_RANGE = is3x.has(symbol)
  ? [3, 4, 5]
  : is2x.has(symbol)
    ? [2, 2.5, 3, 3.5, 4]
    : [1.5, 2, 2.5, 3];
const SL_RANGE = is3x.has(symbol) ? [18] : is2x.has(symbol) ? [15, 18] : [7, 8, 10, 12, 15, 18];

let best: {
  cfg: Record<string, unknown>;
  wr: number;
  pf: number;
  exp: number;
  trades: number;
  wins: number;
  losses: number;
  score: number;
} | null = null;

const allResults: Array<{
  cfg: Record<string, unknown>;
  wr: number;
  pf: number;
  exp: number;
  trades: number;
}> = [];

for (const rsiPeriod of RSI_PERIODS) {
  for (const oversoldLevel of OVERSOLD) {
    const bigDipperLevel = oversoldLevel - 4;
    for (const takeProfitPct of TP_RANGE) {
      for (const stopLossPct of SL_RANGE) {
        const cfg = {
          rsiPeriod,
          oversoldLevel,
          bigDipperLevel,
          takeProfitPct,
          stopLossPct,
          name: symbol,
        };
        const sigs = runBacktest(candles, cfg).filter(
          (s) => s.status !== "pending"
        );
        if (sigs.length < 5) continue;
        const wins = sigs.filter((s) => s.status === "won").length;
        const losses = sigs.filter((s) => s.status === "lost").length;
        const wr = (wins / sigs.length) * 100;
        const pf =
          (wins * takeProfitPct) / (losses * stopLossPct || 0.001);
        const exp = (wr / 100) * takeProfitPct + (1 - wr / 100) * -stopLossPct;
        allResults.push({ cfg, wr, pf, exp, trades: sigs.length });
        if (wr < 70 || pf < 1.4 || exp < 0.8) continue;
        const score = wr * wr * Math.log(sigs.length) * pf;
        if (!best || score > best.score) {
          best = { cfg, wr, pf, exp, trades: sigs.length, wins, losses, score };
        }
      }
    }
  }
}

if (best) {
  console.log(`\n✅ ${symbol} — config found!`);
  console.log(
    `   WR: ${best.wr.toFixed(1)}% | PF: ${best.pf.toFixed(2)} | exp: ${best.exp.toFixed(2)}% | trades: ${best.trades}`
  );
  console.log(
    `   rsi${best.cfg.rsiPeriod} os${best.cfg.oversoldLevel} bd${best.cfg.bigDipperLevel} tp${best.cfg.takeProfitPct} sl${best.cfg.stopLossPct}`
  );
} else {
  console.log(`\n❌ ${symbol} — no config cleared floors (WR≥70, PF≥1.4, exp≥0.8%)`);
  // Show top 5 by WR
  allResults.sort((a, b) => b.wr - a.wr || b.pf - a.pf);
  console.log("\nTop 5 by WR:");
  allResults.slice(0, 5).forEach((r) => {
    const c = r.cfg as Record<string, number>;
    console.log(
      `   WR: ${r.wr.toFixed(1)}% | PF: ${r.pf.toFixed(2)} | exp: ${r.exp.toFixed(2)}% | trades: ${r.trades} | rsi${c.rsiPeriod} os${c.oversoldLevel} bd${c.bigDipperLevel} tp${c.takeProfitPct} sl${c.stopLossPct}`
    );
  });
}
