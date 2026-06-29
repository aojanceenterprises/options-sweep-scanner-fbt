import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const webinarSessionsTable = pgTable("webinar_sessions", {
  id:         text("id").primaryKey(),
  sessionId:  text("session_id").notNull().unique(),
  visitedAt:  timestamp("visited_at", { withTimezone: true }).notNull().defaultNow(),
});

export type WebinarSession = typeof webinarSessionsTable.$inferSelect;
