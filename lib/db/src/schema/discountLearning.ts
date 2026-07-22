import { pgTable, text, real, timestamp, integer } from "drizzle-orm/pg-core";

/**
 * Mined performance patterns — one row per slice per learning cycle.
 * Slices: by tier, conviction band, discount depth, or ticker.
 * These accumulate over time; only the latest cycle's rows are "current".
 */
export const optionDiscountPatternsTable = pgTable("option_discount_patterns", {
  id:          text("id").primaryKey(),
  computedAt:  timestamp("computed_at", { withTimezone: true }).notNull(),
  patternType: text("pattern_type").notNull(), // 'by_tier' | 'by_conviction_band' | 'by_discount_depth' | 'by_ticker'
  key:         text("key").notNull(),           // e.g. 'swing', 'high', '50-59pct', 'NVDA'
  sampleSize:  integer("sample_size").notNull(),
  winRate:     real("win_rate").notNull(),       // fraction 0-1
  avgPeakReturn: real("avg_peak_return").notNull(),
  t1HitRate:   real("t1_hit_rate").notNull(),
  t2HitRate:   real("t2_hit_rate").notNull(),
  t3HitRate:   real("t3_hit_rate").notNull(),
});

/**
 * Learned conviction component weights — one row per calibration cycle.
 * Multipliers start at 1.0 (= base formula) and drift based on
 * historical correlation of each component with winning outcomes.
 *
 * Applied at scan time: effectiveWeight = baseWeight × multiplier
 * Then all four scaled weights are normalized so their sum = 100.
 */
export const optionDiscountWeightsTable = pgTable("option_discount_weights", {
  id:          text("id").primaryKey(),
  computedAt:  timestamp("computed_at", { withTimezone: true }).notNull(),
  sampleSize:  integer("sample_size").notNull(), // # tracked setups used for calibration

  // Multipliers for the four conviction components (default 1.0)
  dropMagnitudeMultiplier:  real("drop_magnitude_multiplier").notNull().default(1),
  trendMultiplier:          real("trend_multiplier").notNull().default(1),
  volOiMultiplier:          real("vol_oi_multiplier").notNull().default(1),
  strikeProximityMultiplier: real("strike_proximity_multiplier").notNull().default(1),

  // Derived effective weights (post-normalization) — stored for transparency
  dropMagnitudeWeight:  real("drop_magnitude_weight").notNull().default(35),
  trendWeight:          real("trend_weight").notNull().default(25),
  volOiWeight:          real("vol_oi_weight").notNull().default(25),
  strikeProximityWeight: real("strike_proximity_weight").notNull().default(15),

  // Lift data — how much each component correlates with wins
  dropLift:   real("drop_lift"),   // (highBucket.winRate / overall.winRate) - 1
  trendLift:  real("trend_lift"),
  volOiLift:  real("vol_oi_lift"),
  strikeLift: real("strike_lift"),
});

export type OptionDiscountPattern = typeof optionDiscountPatternsTable.$inferSelect;
export type OptionDiscountWeights = typeof optionDiscountWeightsTable.$inferSelect;
