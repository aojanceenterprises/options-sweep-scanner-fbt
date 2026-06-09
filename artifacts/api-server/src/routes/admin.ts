import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { randomUUID } from "crypto";
import { eq, desc } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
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

router.get("/admin/users", requireAdmin, async (_req, res) => {
  const users = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      tier: usersTable.tier,
      tierExpiresAt: usersTable.tierExpiresAt,
      createdAt: usersTable.createdAt,
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt))
    .limit(50);
  res.json(users);
});

// ─── POST /api/admin/simulate ─────────────────────────────────────────────────
// Fires a fake webhook event directly against the DB — no HTTP round-trip needed.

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
    res.json({ ok: true, email: normalizedEmail, tier, expiresAt: expiry?.toISOString() ?? null, action: "created" });
    return;
  }

  // For purchase: upgrade only. For direct set: always apply.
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

  res.json({ ok: true, email: normalizedEmail, tier: newTier, expiresAt: newExpiry?.toISOString() ?? null, action: "updated" });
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
