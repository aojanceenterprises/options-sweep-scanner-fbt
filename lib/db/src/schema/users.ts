import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id:               text("id").primaryKey(),
  email:            text("email").notNull().unique(),
  firstName:        text("first_name"),
  lastName:         text("last_name"),
  phone:            text("phone"),
  // none | free | standard | pro | lifetime
  tier:             text("tier").notNull().default("none"),
  tierExpiresAt:    timestamp("tier_expires_at", { withTimezone: true }),
  sessionToken:     text("session_token"),
  sessionExpiresAt: timestamp("session_expires_at", { withTimezone: true }),
  referralSource:   text("referral_source"),
  lastLoginAt:      timestamp("last_login_at", { withTimezone: true }),
  bannedAt:         timestamp("banned_at", { withTimezone: true }),
  // Set once, the first time this email is ever granted the free tier — persists
  // through refunds/tier resets so a bare opt-in can never re-grant a second free
  // trial for the same email (one 30-day free trial per email, ever, unless an
  // admin explicitly resets it).
  freeTrialUsedAt:  timestamp("free_trial_used_at", { withTimezone: true }),
  createdAt:        timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:        timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(usersTable);
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;

// Tier hierarchy (higher index = more access)
export type UserTier = "none" | "free" | "standard" | "pro" | "lifetime";
export const TIER_RANK: Record<UserTier, number> = {
  none:     0,
  free:     1,
  standard: 2,
  pro:      3,
  lifetime: 4,
};
