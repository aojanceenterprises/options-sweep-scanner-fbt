import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { randomUUID } from "crypto";
import { eq, desc, or, ilike, sql } from "drizzle-orm";
import { db, usersTable, webhookEventsTable } from "@workspace/db";
import type { UserTier } from "@workspace/db";

const router: IRouter = Router();

const ADMIN_EMAIL = "blosier218@gmail.com";

// ─── Admin auth middleware ────────────────────────────────────────────────────

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) { res.status(401).json({ error: "Unauthorized" }); return; }
  const token = auth.slice(7);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.sessionToken, token));
  if (!user || user.email !== ADMIN_EMAIL) { res.status(403).json({ error: "Admin only" }); return; }
  next();
}

// ─── GET /api/admin/users ─────────────────────────────────────────────────────
// Optional ?q=<search> filters by email, name, or phone (case-insensitive)

router.get("/admin/users", requireAdmin, async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  const baseQuery = db
    .select({
      id:           usersTable.id,
      email:        usersTable.email,
      firstName:    usersTable.firstName,
      lastName:     usersTable.lastName,
      phone:        usersTable.phone,
      tier:         usersTable.tier,
      tierExpiresAt: usersTable.tierExpiresAt,
      createdAt:    usersTable.createdAt,
      updatedAt:    usersTable.updatedAt,
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt));

  const users = q
    ? await baseQuery.where(
        or(
          ilike(usersTable.email, `%${q}%`),
          ilike(sql`coalesce(${usersTable.firstName}, '')`, `%${q}%`),
          ilike(sql`coalesce(${usersTable.lastName},  '')`, `%${q}%`),
          ilike(sql`coalesce(${usersTable.phone},     '')`, `%${q}%`),
        )
      )
    : await baseQuery;

  res.json(users);
});

// ─── GET /api/admin/users/:email/events ──────────────────────────────────────
// Full webhook event history for a single user

router.get("/admin/users/:email/events", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email)).toLowerCase().trim();
  const events = await db
    .select()
    .from(webhookEventsTable)
    .where(eq(webhookEventsTable.email, email))
    .orderBy(desc(webhookEventsTable.createdAt))
    .limit(50);
  res.json(events);
});

// ─── POST /api/admin/simulate ─────────────────────────────────────────────────

function addDays(d: Date, n: number) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
function addYears(d: Date, n: number) { const r = new Date(d); r.setFullYear(r.getFullYear() + n); return r; }

const TIER_RANK: Record<UserTier, number> = { none: 0, free: 1, standard: 2, pro: 3, lifetime: 4 };

function tierExpiry(tier: UserTier): Date | null {
  switch (tier) {
    case "free":     return addDays(new Date(), 30);
    case "standard": return addYears(new Date(), 2);
    case "pro":      return addYears(new Date(), 2);
    case "lifetime": return null;
    default:         return null;
  }
}

router.post("/admin/simulate", requireAdmin, async (req, res) => {
  const { email, tier, event } = req.body as {
    email?: string;
    tier?: UserTier;
    event?: "purchase" | "refund" | "reset";
  };

  if (!email || !tier) {
    res.status(400).json({ error: "email and tier required" });
    return;
  }

  const normalizedEmail = email.toLowerCase().trim();

  if (event === "reset") {
    await db.update(usersTable)
      .set({ tier: "none", tierExpiresAt: null, sessionToken: null, sessionExpiresAt: null, updatedAt: new Date() })
      .where(eq(usersTable.email, normalizedEmail));

    await db.insert(webhookEventsTable).values({
      id: randomUUID(),
      email: normalizedEmail,
      event: "reset",
      source: "admin",
    });

    res.json({ ok: true, email: normalizedEmail, tier: "none", action: "reset" });
    return;
  }

  const expiry = tierExpiry(tier);
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, normalizedEmail));

  if (!existing) {
    await db.insert(usersTable).values({
      id: randomUUID(),
      email: normalizedEmail,
      tier,
      tierExpiresAt: expiry,
    });

    await db.insert(webhookEventsTable).values({
      id: randomUUID(),
      email: normalizedEmail,
      event: "purchase",
      tier,
      source: "admin",
    });

    res.json({ ok: true, email: normalizedEmail, tier, expiresAt: expiry?.toISOString() ?? null, action: "created" });
    return;
  }

  const isForcedSet = event !== "purchase";
  const existingTier = existing.tier as UserTier;
  const newTier = isForcedSet
    ? tier
    : (TIER_RANK[tier] > TIER_RANK[existingTier] ? tier : existingTier);

  const newExpiry = newTier === "lifetime"
    ? null
    : expiry && (!existing.tierExpiresAt || expiry > existing.tierExpiresAt)
      ? expiry
      : existing.tierExpiresAt;

  await db.update(usersTable)
    .set({ tier: newTier, tierExpiresAt: newExpiry, updatedAt: new Date() })
    .where(eq(usersTable.email, normalizedEmail));

  await db.insert(webhookEventsTable).values({
    id: randomUUID(),
    email: normalizedEmail,
    event: "purchase",
    tier: newTier,
    source: "admin",
  });

  res.json({ ok: true, email: normalizedEmail, tier: newTier, expiresAt: newExpiry?.toISOString() ?? null, action: "updated" });
});

// ─── PATCH /api/admin/users/:email/tier ──────────────────────────────────────
// Direct tier set (no upgrade-only logic — admin can set anything)

router.patch("/admin/users/:email/tier", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email)).toLowerCase().trim();
  const { tier } = req.body as { tier?: UserTier };

  if (!tier) { res.status(400).json({ error: "tier required" }); return; }

  const expiry = tierExpiry(tier);

  await db.update(usersTable)
    .set({ tier, tierExpiresAt: expiry, updatedAt: new Date() })
    .where(eq(usersTable.email, email));

  await db.insert(webhookEventsTable).values({
    id: randomUUID(),
    email,
    event: "admin-tier-change",
    tier,
    source: "admin",
  });

  res.json({ ok: true, email, tier, expiresAt: expiry?.toISOString() ?? null });
});

// ─── DELETE /api/admin/users/:email ──────────────────────────────────────────

router.delete("/admin/users/:email", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email)).toLowerCase().trim();
  await db.update(usersTable)
    .set({ tier: "none", tierExpiresAt: null, sessionToken: null, sessionExpiresAt: null, updatedAt: new Date() })
    .where(eq(usersTable.email, email));
  res.json({ ok: true });
});

export default router;
