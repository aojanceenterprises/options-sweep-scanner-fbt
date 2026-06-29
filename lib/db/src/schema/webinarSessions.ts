import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const webinarSessionsTable = pgTable("webinar_sessions", {
  id:          text("id").primaryKey(),
  sessionId:   text("session_id").notNull().unique(),
  visitedAt:   timestamp("visited_at", { withTimezone: true }).notNull().defaultNow(),
  utmSource:   text("utm_source"),
  utmMedium:   text("utm_medium"),
  utmCampaign: text("utm_campaign"),
  utmContent:  text("utm_content"),
  utmTerm:     text("utm_term"),
  affId:       text("aff_id"),
});

export type WebinarSession = typeof webinarSessionsTable.$inferSelect;
