import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const webhookEventsTable = pgTable("webhook_events", {
  id:             text("id").primaryKey(),
  email:          text("email").notNull(),
  event:          text("event").notNull(),       // purchase | refund | optin | unknown
  productName:    text("product_name"),
  tier:           text("tier"),                  // tier granted or revoked
  source:         text("source"),               // clickfunnels | make | direct
  referralSource: text("referral_source"),      // utm_source extracted from CF payload
  rawPayload:     text("raw_payload"),          // full JSON string for debugging
  createdAt:      timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertWebhookEventSchema = createInsertSchema(webhookEventsTable);
export type InsertWebhookEvent = z.infer<typeof insertWebhookEventSchema>;
export type WebhookEvent = typeof webhookEventsTable.$inferSelect;
