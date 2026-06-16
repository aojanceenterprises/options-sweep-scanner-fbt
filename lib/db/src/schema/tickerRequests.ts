import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tickerRequestsTable = pgTable("ticker_requests", {
  id:         text("id").primaryKey(),
  email:      text("email").notNull(),
  firstName:  text("first_name"),
  symbol:     text("symbol").notNull(),
  notes:      text("notes"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertTickerRequestSchema = createInsertSchema(tickerRequestsTable);
export type InsertTickerRequest = z.infer<typeof insertTickerRequestSchema>;
export type TickerRequest = typeof tickerRequestsTable.$inferSelect;
