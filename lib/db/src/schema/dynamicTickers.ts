import { pgTable, text, uuid, timestamp, integer, real } from "drizzle-orm/pg-core";

export const dynamicTickersTable = pgTable("dynamic_tickers", {
  id:             uuid("id").primaryKey().defaultRandom(),
  symbol:         text("symbol").notNull().unique(),
  name:           text("name").notNull(),
  rsiPeriod:      integer("rsi_period").notNull().default(14),
  oversoldLevel:  integer("oversold_level").notNull().default(40),
  bigDipperLevel: integer("big_dipper_level").notNull().default(36),
  takeProfitPct:  real("take_profit_pct").notNull().default(3.0),
  stopLossPct:    real("stop_loss_pct").notNull().default(8.0),
  addedAt:        timestamp("added_at").notNull().defaultNow(),
});
