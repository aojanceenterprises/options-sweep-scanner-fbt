import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { randomUUID } from "crypto";
import { eq, desc, or, ilike, sql, isNotNull } from "drizzle-orm";
import { db, usersTable, webhookEventsTable, signalsTable, feedbackTable, tickerRequestsTable, dynamicTickersTable } from "@workspace/db";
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
// ?q=<search>   — filter by email, name, or phone
// ?tier=<tier>  — filter by tier (free | standard | pro | lifetime | banned)

router.get("/admin/users", requireAdmin, async (req, res) => {
  const q    = typeof req.query.q    === "string" ? req.query.q.trim()    : "";
  const tier = typeof req.query.tier === "string" ? req.query.tier.trim() : "";

  let query = db
    .select({
      id:            usersTable.id,
      email:         usersTable.email,
      firstName:     usersTable.firstName,
      lastName:      usersTable.lastName,
      phone:         usersTable.phone,
      tier:          usersTable.tier,
      tierExpiresAt: usersTable.tierExpiresAt,
      lastLoginAt:   usersTable.lastLoginAt,
      bannedAt:      usersTable.bannedAt,
      createdAt:     usersTable.createdAt,
      updatedAt:     usersTable.updatedAt,
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt))
    .$dynamic();

  // Tier filter
  if (tier === "banned") {
    query = query.where(isNotNull(usersTable.bannedAt));
  } else if (tier) {
    query = query.where(eq(usersTable.tier, tier));
  }

  // Text search
  if (q) {
    query = query.where(
      or(
        ilike(usersTable.email, `%${q}%`),
        ilike(sql`coalesce(${usersTable.firstName}, '')`, `%${q}%`),
        ilike(sql`coalesce(${usersTable.lastName},  '')`, `%${q}%`),
        ilike(sql`coalesce(${usersTable.phone},     '')`, `%${q}%`),
      )
    );
  }

  const users = await query;
  res.json(users);
});

// ─── GET /api/admin/users/:email/events ──────────────────────────────────────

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

// ─── PATCH /api/admin/users/:email/tier ──────────────────────────────────────

router.patch("/admin/users/:email/tier", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email)).toLowerCase().trim();
  const { tier } = req.body as { tier?: UserTier };
  if (!tier) { res.status(400).json({ error: "tier required" }); return; }

  const expiry = tierExpiry(tier);
  await db.update(usersTable)
    .set({ tier, tierExpiresAt: expiry, updatedAt: new Date() })
    .where(eq(usersTable.email, email));

  await db.insert(webhookEventsTable).values({
    id: randomUUID(), email, event: "admin-tier-change", tier, source: "admin",
  });

  res.json({ ok: true, email, tier, expiresAt: expiry?.toISOString() ?? null });
});

// ─── PATCH /api/admin/users/:email/ban ───────────────────────────────────────

router.patch("/admin/users/:email/ban", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email)).toLowerCase().trim();
  const { banned } = req.body as { banned: boolean };

  await db.update(usersTable)
    .set({
      bannedAt:        banned ? new Date() : null,
      sessionToken:    banned ? null : undefined,
      sessionExpiresAt: banned ? null : undefined,
      updatedAt:       new Date(),
    })
    .where(eq(usersTable.email, email));

  await db.insert(webhookEventsTable).values({
    id: randomUUID(), email, event: banned ? "admin-ban" : "admin-unban", source: "admin",
  });

  res.json({ ok: true, email, banned });
});

// ─── POST /api/admin/simulate ─────────────────────────────────────────────────

type SimResult = { ok: boolean; email: string; tier: string; expiresAt: string | null; action: string };

router.post("/admin/simulate", requireAdmin, async (req, res) => {
  const { email, tier, event } = req.body as {
    email?: string; tier?: UserTier; event?: "purchase" | "reset";
  };
  if (!email || !tier) { res.status(400).json({ error: "email and tier required" }); return; }

  const normalizedEmail = email.toLowerCase().trim();

  if (event === "reset") {
    await db.update(usersTable)
      .set({ tier: "none", tierExpiresAt: null, sessionToken: null, sessionExpiresAt: null, bannedAt: null, updatedAt: new Date() })
      .where(eq(usersTable.email, normalizedEmail));
    await db.insert(webhookEventsTable).values({
      id: randomUUID(), email: normalizedEmail, event: "reset", source: "admin",
    });
    res.json({ ok: true, email: normalizedEmail, tier: "none", expiresAt: null, action: "reset" } as SimResult);
    return;
  }

  const expiry = tierExpiry(tier);
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, normalizedEmail));

  if (!existing) {
    await db.insert(usersTable).values({ id: randomUUID(), email: normalizedEmail, tier, tierExpiresAt: expiry });
    await db.insert(webhookEventsTable).values({
      id: randomUUID(), email: normalizedEmail, event: "purchase", tier, source: "admin",
    });
    res.json({ ok: true, email: normalizedEmail, tier, expiresAt: expiry?.toISOString() ?? null, action: "created" } as SimResult);
    return;
  }

  const TIER_RANK: Record<UserTier, number> = { none: 0, free: 1, standard: 2, pro: 3, lifetime: 4 };
  const existingTier = existing.tier as UserTier;
  const newTier = TIER_RANK[tier] > TIER_RANK[existingTier] ? tier : existingTier;
  const newExpiry = newTier === "lifetime" ? null
    : expiry && (!existing.tierExpiresAt || expiry > existing.tierExpiresAt) ? expiry
    : existing.tierExpiresAt;

  await db.update(usersTable)
    .set({ tier: newTier, tierExpiresAt: newExpiry, updatedAt: new Date() })
    .where(eq(usersTable.email, normalizedEmail));

  await db.insert(webhookEventsTable).values({
    id: randomUUID(), email: normalizedEmail, event: "purchase", tier: newTier, source: "admin",
  });

  res.json({ ok: true, email: normalizedEmail, tier: newTier, expiresAt: newExpiry?.toISOString() ?? null, action: "updated" } as SimResult);
});

// ─── DELETE /api/admin/users/inactive (never-logged-in, non-admin) ───────────
// MUST be registered before /:email or Express will swallow "inactive" as a param.
// Accepts either admin session token OR x-bdt-admin secret (for curl/server use).

router.delete("/admin/users/inactive", async (req, res) => {
  const adminSecret = process.env.BDT_ADMIN_SECRET;
  const headerSecret = req.headers["x-bdt-admin"] as string | undefined;
  const bySecret = adminSecret && headerSecret && headerSecret === adminSecret;

  if (!bySecret) {
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer ")) { res.status(401).json({ error: "Unauthorized" }); return; }
    const token = auth.slice(7);
    const [user] = await db.select().from(usersTable).where(eq(usersTable.sessionToken, token));
    if (!user || user.email !== ADMIN_EMAIL) { res.status(403).json({ error: "Admin only" }); return; }
  }

  const result = await db
    .delete(usersTable)
    .where(sql`${usersTable.email} != ${ADMIN_EMAIL} AND ${usersTable.lastLoginAt} IS NULL`);
  res.json({ ok: true, deleted: result.rowCount ?? 0 });
});

// ─── DELETE /api/admin/users/:email ──────────────────────────────────────────

router.delete("/admin/users/:email", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email)).toLowerCase().trim();
  await db.delete(usersTable).where(eq(usersTable.email, email));
  res.json({ ok: true });
});

// ─── DELETE /api/admin/signals/:id ───────────────────────────────────────────

router.delete("/admin/signals/:id", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  await db.delete(signalsTable).where(eq(signalsTable.id, id));
  res.json({ ok: true });
});

// ─── GET /api/admin/feedback ──────────────────────────────────────────────────

router.get("/admin/feedback", requireAdmin, async (_req, res) => {
  const rows = await db
    .select()
    .from(feedbackTable)
    .orderBy(desc(feedbackTable.createdAt));
  res.json(rows);
});

// ─── GET /api/admin/ticker-requests ──────────────────────────────────────────

router.get("/admin/ticker-requests", requireAdmin, async (_req, res) => {
  const rows = await db
    .select()
    .from(tickerRequestsTable)
    .orderBy(desc(tickerRequestsTable.createdAt));
  res.json(rows);
});

// ─── DELETE /api/admin/feedback/:id ──────────────────────────────────────────

router.delete("/admin/feedback/:id", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  await db.delete(feedbackTable).where(eq(feedbackTable.id, id));
  res.json({ ok: true });
});

// ─── DELETE /api/admin/ticker-requests/:id ───────────────────────────────────

router.delete("/admin/ticker-requests/:id", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  await db.delete(tickerRequestsTable).where(eq(tickerRequestsTable.id, id));
  res.json({ ok: true });
});

// ─── PATCH /api/admin/ticker-requests/:id/approve ────────────────────────────

router.patch("/admin/ticker-requests/:id/approve", requireAdmin, async (req, res) => {
  const id = String(req.params.id);
  await db
    .update(tickerRequestsTable)
    .set({ approvedAt: new Date() })
    .where(eq(tickerRequestsTable.id, id));
  res.json({ ok: true });
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function addDays(d: Date, n: number) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
function addYears(d: Date, n: number) { const r = new Date(d); r.setFullYear(r.getFullYear() + n); return r; }

function tierExpiry(tier: UserTier): Date | null {
  switch (tier) {
    case "free":     return addDays(new Date(), 30);
    case "standard": return addYears(new Date(), 2);
    case "pro":      return addYears(new Date(), 2);
    case "lifetime": return null;
    default:         return null;
  }
}

// ─── GET /api/admin/tickers ───────────────────────────────────────────────────

router.get("/admin/tickers", requireAdmin, async (req, res) => {
  const tickers = await db.select().from(dynamicTickersTable).orderBy(desc(dynamicTickersTable.addedAt));
  res.json(tickers);
});

// ─── POST /api/admin/tickers ──────────────────────────────────────────────────

router.post("/admin/tickers", requireAdmin, async (req, res): Promise<void> => {
  const { symbol, name, rsiPeriod, oversoldLevel, bigDipperLevel, takeProfitPct, stopLossPct } = req.body;
  if (!symbol || !name) { res.status(400).json({ error: "symbol and name are required" }); return; }
  const sym = String(symbol).trim().toUpperCase();
  const [existing] = await db.select({ id: dynamicTickersTable.id }).from(dynamicTickersTable).where(eq(dynamicTickersTable.symbol, sym));
  if (existing) { res.status(409).json({ error: `${sym} is already in the dynamic watchlist` }); return; }
  const [row] = await db.insert(dynamicTickersTable).values({
    symbol:         sym,
    name:           String(name).trim(),
    rsiPeriod:      Number(rsiPeriod)      || 14,
    oversoldLevel:  Number(oversoldLevel)  || 40,
    bigDipperLevel: Number(bigDipperLevel) || 36,
    takeProfitPct:  Number(takeProfitPct)  || 3.0,
    stopLossPct:    Number(stopLossPct)    || 8.0,
  }).returning();
  res.status(201).json(row);
});

// ─── DELETE /api/admin/tickers/:symbol ───────────────────────────────────────

router.delete("/admin/tickers/:symbol", requireAdmin, async (req, res): Promise<void> => {
  const sym = String(req.params.symbol).toUpperCase();
  await db.delete(dynamicTickersTable).where(eq(dynamicTickersTable.symbol, sym));
  res.json({ ok: true });
});

export default router;
