import { pgTable, text, real, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const signalsTable = pgTable("signals", {
  id: text("id").primaryKey(),
  symbol: text("symbol").notNull(),
  entryPrice: real("entry_price").notNull(),
  stopLoss: real("stop_loss").notNull(),
  takeProfit: real("take_profit").notNull(),
  entryTime: timestamp("entry_time", { withTimezone: true }).notNull(),
  exitTime: timestamp("exit_time", { withTimezone: true }),
  exitPrice: real("exit_price"),
  status: text("status").notNull().default("pending"),
  pnlPercent: real("pnl_percent"),
  rsiAtEntry: real("rsi_at_entry").notNull(),
  tier: integer("tier").notNull().default(1),
  tierName: text("tier_name").notNull().default("Coiled"),
  currentPrice: real("current_price"),
  progressPercent: real("progress_percent"),
  optionEntryPrice: real("option_entry_price"),
  // Real option price at the close/exit moment — locked once the trade closes so
  // closed signals show the same gain forever without a per-row Polygon fetch.
  optionExitPrice: real("option_exit_price"),
  // Standard option contract metadata — LOCKED at signal fire time so the
  // recommended call (strike/expiry/entry) is identical across every view and
  // never drifts as time passes. Nullable for legacy rows (backfilled).
  optionStrike: real("option_strike"),
  optionExpiry: text("option_expiry"), // YYYY-MM-DD
  optionIv: real("option_iv"),
  optionContract: text("option_contract"),
  optionDataSource: text("option_data_source"), // 'polygon' | 'yahoo' | 'unavailable' (legacy: 'black-scholes')
  optionOpenInterest: real("option_open_interest"),
  optionDayVolume: real("option_day_volume"),
  optionSpreadQuality: text("option_spread_quality"),
  candleSnapshot: text("candle_snapshot"),
  // 'live' = detected by auto-scanner | 'backtest' = seeded from historical data
  source: text("source").notNull().default("live"),
  // 'little' = Little Dipper (deepest dip, VIP signal) | 'big' = Big Dipper (standard signal)
  signalType: text("signal_type"),
});

export const insertSignalSchema = createInsertSchema(signalsTable);
export type InsertSignal = z.infer<typeof insertSignalSchema>;
export type Signal = typeof signalsTable.$inferSelect;
