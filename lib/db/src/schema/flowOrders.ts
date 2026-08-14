/**
 * Flow Orders — one row per reconstructed institutional order (burst or spread structure).
 *
 * Populated by GET /discount-options/orders.
 * Used for:
 *   1. Deduplication across refreshes (onConflictDoNothing on orderKey)
 *   2. T+1 OI confirmation (next day's scan compares new OI vs priorOI)
 *   3. T-1 view reconstruction (fields sufficient to re-render the row without live data)
 */
import { pgTable, text, real, integer, bigint, timestamp } from "drizzle-orm/pg-core";

export const flowOrdersTable = pgTable("flow_orders", {
  id:                integer("id").primaryKey().generatedAlwaysAsIdentity(),

  /** Stable dedup key: `${contractTicker}:${burstStartMs}` for bursts,
   *  `spread:${longLegContractTicker}:${burstStartMs}` for structures. */
  orderKey:          text("order_key").notNull().unique(),

  /** 'burst' | 'structure' */
  kind:              text("kind").notNull(),

  /** ET trading date when the order was first stored (YYYY-MM-DD). */
  tradingDate:       text("trading_date").notNull(),

  /** Burst start time (ms since epoch). Stored for T-1 sort / display. */
  burstStartMs:      bigint("burst_start_ms", { mode: "number" }).notNull(),

  // ── Contract identity (needed for T+1 OI lookup) ───────────────────────
  contractTicker:    text("contract_ticker").notNull(),  // long leg for structures
  symbol:            text("symbol").notNull(),
  contractType:      text("contract_type").notNull(),    // 'call' | 'put'
  strike:            real("strike").notNull(),
  expiry:            text("expiry").notNull(),           // YYYY-MM-DD
  dte:               integer("dte").notNull().default(0),
  otmPct:            real("otm_pct"),
  underlyingPrice:   real("underlying_price").notNull().default(0),

  // ── Order metrics ───────────────────────────────────────────────────────
  orderSize:         integer("order_size").notNull(),
  /** Net premium for structures; burst VWAP × size × 100 for bursts. */
  orderDollars:      real("order_dollars").notNull(),
  /** Gross premium for spread structures only. */
  grossDollars:      real("gross_dollars"),
  /** Partner leg's strike for spread structures. */
  partnerStrike:     real("partner_strike"),
  priorOI:           integer("prior_oi").notNull(),
  dayVolume:         integer("day_volume").notNull().default(0),

  // ── Execution texture (for T-1 row reconstruction) ─────────────────────
  printCount:        integer("print_count").notNull().default(0),
  distinctExchanges: integer("distinct_exchanges").notNull().default(0),
  /** Comma-separated tag strings: e.g. "SWEEP,SPREAD,NEW-STRIKE" */
  tags:              text("tags").notNull().default(""),

  // ── T+1 OI confirmation ─────────────────────────────────────────────────
  /** 'awaiting' | 'opened' | 'churned' | 'unmeasurable' */
  tPlus1Status:      text("t_plus1_status").notNull().default("awaiting"),
  /** OI change: new_OI − priorOI. Null until reconciled OR when unmeasurable. */
  tPlus1OiDelta:     real("t_plus1_oi_delta"),
  /**
   * How the verdict was reached:
   *   'measured'     — Polygon returned an OI value (even 0) for this contract.
   *   'unmeasurable' — Polygon has no record (delisted / bad ticker / never listed).
   *   null           — awaiting (not yet reconciled).
   */
  tPlus1Source:      text("t_plus1_source"),
  reconciledAt:      timestamp("reconciled_at", { withTimezone: true }),

  createdAt:         timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type FlowOrderRow = typeof flowOrdersTable.$inferSelect;
export type InsertFlowOrder = typeof flowOrdersTable.$inferInsert;
