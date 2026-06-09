import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { z } from "zod";

const router: IRouter = Router();

const TOKEN_TTL_DAYS = 30;

function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
// Accepts an email. If that email has a user record (i.e. they purchased),
// issues a 30-day session token. Returns 401 if the email is not registered.
router.post("/auth/login", async (req, res) => {
  const Body = z.object({ email: z.string().email() });
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email" });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email));

  if (!user || user.tier === "none") {
    res.status(401).json({ error: "No active purchase found for this email." });
    return;
  }

  const token = randomUUID();
  const expiresAt = addDays(new Date(), TOKEN_TTL_DAYS);

  await db
    .update(usersTable)
    .set({ sessionToken: token, sessionExpiresAt: expiresAt, updatedAt: new Date() })
    .where(eq(usersTable.email, email));

  req.log.info({ email, tier: user.tier }, "User logged in");

  res.json({
    token,
    expiresAt: expiresAt.toISOString(),
    email: user.email,
    tier: user.tier,
  });
});

// ─── GET /api/auth/me ──────────────────────────────────────────────────────────
// Validates the Bearer token and returns the current user + tier.
router.get("/auth/me", async (req, res) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    res.status(401).json({ error: "No token" });
    return;
  }

  const token = auth.slice(7);
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.sessionToken, token));

  if (!user) {
    res.status(401).json({ error: "Invalid token" });
    return;
  }

  if (user.sessionExpiresAt && user.sessionExpiresAt < new Date()) {
    res.status(401).json({ error: "Token expired" });
    return;
  }

  res.json({ email: user.email, tier: user.tier });
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
router.post("/auth/logout", async (req, res) => {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7);
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.sessionToken, token));
    if (user) {
      await db
        .update(usersTable)
        .set({ sessionToken: null, sessionExpiresAt: null, updatedAt: new Date() })
        .where(eq(usersTable.id, user.id));
    }
  }
  res.json({ ok: true });
});

export default router;
