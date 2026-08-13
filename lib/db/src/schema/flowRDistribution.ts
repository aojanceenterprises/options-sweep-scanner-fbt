/**
 * Flow r-distribution log — persists per-signal r values (instDomPremium / chainOpenValue)
 * for FULL-basis signals only (chainOpenValue complete).
 *
 * After 5 trading sessions we re-derive p20/p95 from the pooled distribution
 * to finalise the V2_REL_SIZE_FLOOR and V2_REL_SIZE_CAP constants.
 *
 * PARTIAL-basis signals are excluded — their chainOpenValue is truncated, making
 * r an overestimate that would skew the empirical distribution upward.
 */
import { pgTable, text, real, integer, timestamp } from "drizzle-orm/pg-core";

export const flowRDistributionTable = pgTable("flow_r_distribution", {
  id:                 integer("id").primaryKey().generatedAlwaysAsIdentity(),
  symbol:             text("symbol").notNull(),
  expiry:             text("expiry").notNull(),             // YYYY-MM-DD
  direction:          text("direction").notNull(),           // 'call' | 'put'
  tradingDate:        text("trading_date").notNull(),        // ET date YYYY-MM-DD
  r:                  real("r").notNull(),                   // instDomPremium / chainOpenValue
  instDomPremium:     real("inst_dom_premium").notNull(),    // $USD
  chainOpenValue:     real("chain_open_value").notNull(),    // $USD
  convictionScore:    integer("conviction_score").notNull(), // 0–100
  scannedAt:          timestamp("scanned_at", { withTimezone: true }).notNull().defaultNow(),
});

export type FlowRDistributionRow = typeof flowRDistributionTable.$inferSelect;
export type InsertFlowRDistribution = typeof flowRDistributionTable.$inferInsert;
