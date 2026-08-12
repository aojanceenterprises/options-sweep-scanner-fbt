import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Tracks when the flow scanner first detected each option contract as having
 * unusual activity (spike above threshold). Inserted once per contract per
 * trading day with ON CONFLICT DO NOTHING — so the timestamp never advances,
 * giving a true "first noticed" anchor that survives server restarts.
 *
 * Cleanup: old trading-date rows are deleted at the start of each new scan day.
 */
export const optionContractFirstSeenTable = pgTable("option_contract_first_seen", {
  contractTicker: text("contract_ticker").primaryKey(),
  tradingDate:    text("trading_date").notNull(),      // YYYY-MM-DD — for daily cleanup
  firstSeenAt:    timestamp("first_seen_at", { withTimezone: true }).notNull(),
});
