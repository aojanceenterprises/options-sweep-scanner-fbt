/**
 * Underlying price integrity — last-known-good (LKG) store + suspect event log.
 *
 * tickerPricesTable: one row per ticker, upserted every scan cycle with the
 * accepted underlying price and the Polygon tier that supplied it.
 * Used by the scanner to detect suspect prices (> 15% deviation from LKG)
 * and exclude affected tickers for that cycle rather than scanning with a
 * corrupted ATM anchor.
 *
 * tickerPriceSuspectEventsTable: append-only event log. Each row captures one
 * priceSuspect fire — the fetched price, the LKG it was compared against,
 * the retry result, and the final outcome (excluded | retry_accepted).
 */
import {
  pgTable,
  text,
  real,
  boolean,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";

// ── LKG price store ────────────────────────────────────────────────────────

export const tickerPricesTable = pgTable("ticker_prices", {
  /** Stock symbol, upper-case. Unique — one row per ticker, upserted each scan. */
  symbol:     text("symbol").notNull().unique(),
  /** Accepted underlying price (USD). */
  price:      real("price").notNull(),
  /**
   * Polygon tier that supplied the price:
   *   'lastTrade'   — t.lastTrade.p  (highest confidence)
   *   'dayClose'    — t.day.c
   *   'prevDayClose' — t.prevDay.c   (lowest confidence, logged as degraded)
   */
  tier:       text("tier").notNull(),
  /** true when sourced from prevDay.c — monitor for repeated occurrences. */
  degraded:   boolean("degraded").notNull().default(false),
  /** When this LKG was last updated. Used to compute LKG window (< 4 calendar days). */
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TickerPriceRow    = typeof tickerPricesTable.$inferSelect;
export type InsertTickerPrice = typeof tickerPricesTable.$inferInsert;

// ── Suspect event log ─────────────────────────────────────────────────────

export const tickerPriceSuspectEventsTable = pgTable("ticker_price_suspect_events", {
  id:           integer("id").primaryKey().generatedAlwaysAsIdentity(),
  symbol:       text("symbol").notNull(),
  /** Price returned by Polygon this cycle. */
  fetchedPrice: real("fetched_price").notNull(),
  /** LKG price at the time of comparison. */
  lkgPrice:     real("lkg_price").notNull(),
  /** Absolute deviation, stored as integer percent (e.g. 23 = 23%). */
  deviationPct: integer("deviation_pct").notNull(),
  /** Polygon tier that supplied the suspect price. */
  tier:         text("tier").notNull(),
  /** Price returned by the retry call, or null if retry failed / returned no price. */
  retryPrice:   real("retry_price"),
  /**
   * Final outcome:
   *   'excluded'       — ticker excluded from this scan cycle (retry still deviant or failed)
   *   'retry_accepted' — retry price passed LKG check, used in place of original fetch
   */
  outcome:      text("outcome").notNull(),
  recordedAt:   timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TickerPriceSuspectEventRow    = typeof tickerPriceSuspectEventsTable.$inferSelect;
export type InsertTickerPriceSuspectEvent = typeof tickerPriceSuspectEventsTable.$inferInsert;
