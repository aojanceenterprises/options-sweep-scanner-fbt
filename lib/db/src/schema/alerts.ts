import { pgTable, text, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Persisted feed of "big move" events so they survive refreshes/new sessions,
// unlike the ephemeral client-side toast in use-live-alerts.ts (which only
// fires live, once, for whoever happens to have the tab open at that moment).
export const alertsTable = pgTable("alerts", {
  id: text("id").primaryKey(),
  // 'mover' = a watchlist ticker we trade | 'sector' = a sector ETF (context, not a trade signal)
  // | 'entry' = a fresh setup just fired | 'win' = a trade hit its take-profit target
  // (losses are intentionally NOT recorded here — entries + wins only, mirrors the
  // existing Telegram preference to only ping actionable/positive events).
  kind: text("kind").notNull(),
  symbol: text("symbol").notNull(),
  name: text("name"), // sector/ETF display name, null for regular tickers
  changePercent: real("change_percent").notNull(),
  price: real("price").notNull(),
  // Short AI-generated "why it moved" one-liner (Gemini + Google Search grounding).
  // Nullable — a Gemini hiccup must never block recording the alert itself.
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAlertSchema = createInsertSchema(alertsTable);
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type AlertRow = typeof alertsTable.$inferSelect;
