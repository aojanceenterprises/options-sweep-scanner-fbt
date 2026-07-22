import { pgTable, text, real, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const optionDiscountsTable = pgTable("option_discounts", {
  id: text("id").primaryKey(),
  symbol: text("symbol").notNull(),
  companyName: text("company_name").notNull(),
  contractTicker: text("contract_ticker").notNull(),
  strike: real("strike").notNull(),
  expiry: text("expiry").notNull(),           // YYYY-MM-DD
  optionType: text("option_type").notNull(),  // 'call' | 'put'
  peakPrice: real("peak_price").notNull(),
  peakDate: text("peak_date").notNull(),      // YYYY-MM-DD
  currentPrice: real("current_price").notNull(),
  discountPct: real("discount_pct").notNull(),
  tier: text("tier").notNull(),               // 'bounce' | 'swing' | 'position'
  underlyingPrice: real("underlying_price").notNull(),
  openInterest: real("open_interest"),
  dayVolume: real("day_volume"),
  dte: integer("dte").notNull(),
  triggerDate: text("trigger_date"),   // YYYY-MM-DD — first bar where discount crossed tier threshold
  triggerPrice: real("trigger_price"), // option price at trigger date
  // Underlying stock context — computed at scan time from 30-day daily bars
  underlyingPctOffLow: real("underlying_pct_off_low"),   // how far above 20-day low the stock is now (%)
  underlyingTrend: text("underlying_trend"),             // 'up' | 'flat' | 'down'
  underlyingRecentDrop: boolean("underlying_recent_drop").default(false), // true = 1.5%+ drop in last 2 sessions
  // Conviction scoring — added to surface high-quality setups vs noise
  convictionScore: integer("conviction_score"),          // 0-100 composite score
  volOiRatio: real("vol_oi_ratio"),                      // dayVolume / openInterest (unusual when > 0.5)
  underlyingDropPct: real("underlying_drop_pct"),        // % the underlying fell from its recent local high
  isActive: boolean("is_active").notNull().default(true),
  // T1/T2/T3 milestone hit timestamps — stamped the first time current price crosses the threshold
  // T1 = triggerPrice × 1.5 (+50%), T2 = triggerPrice × 2.0 (+100%), T3 = triggerPrice × 3.0 (+200%)
  t1HitAt: timestamp("t1_hit_at", { withTimezone: true }),
  t2HitAt: timestamp("t2_hit_at", { withTimezone: true }),
  t3HitAt: timestamp("t3_hit_at", { withTimezone: true }),
  // Highest option return % seen across all scans while this row was active (negative = loss)
  peakReturnPct: real("peak_return_pct"),
  // Why did this setup leave the active list?
  // 'superseded'       — a better contract replaced it on the same symbol this scan
  // 'no_signal'        — the symbol no longer qualifies (recovered, low liquidity, etc.)
  // 'no_contracts'     — Polygon returned an empty chain for this symbol
  // 'window_closed'    — entry window expired without the setup being replaced
  // 'expired_contract' — DTE hit 0, option contract has expired
  archivedReason: text("archived_reason"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  scannedAt: timestamp("scanned_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertOptionDiscountSchema = createInsertSchema(optionDiscountsTable);
export type InsertOptionDiscount = z.infer<typeof insertOptionDiscountSchema>;
export type OptionDiscount = typeof optionDiscountsTable.$inferSelect;
