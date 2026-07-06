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
router.post("/auth/login", async (req, res) => {
  const Body = z.object({ email: z.string().email() });
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email" });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  let [user] = await db.select().from(usersTable).where(eq(usersTable.email, email));

  // No auto-registration — accounts are created only via the ClickFunnels opt-in form.
  // If the email isn't in the DB, reject with a friendly message pointing them to the funnel.
  if (!user) {
    res.status(401).json({
      error: "This email isn't registered. Sign up at findbettertrades.com to get access.",
      notRegistered: true,
    });
    return;
  }

  // Banned check
  if (user.bannedAt) {
    res.status(403).json({ error: "Your account has been suspended. Please contact support." });
    return;
  }

  if (user.tier === "none") {
    res.status(401).json({ error: "Your access has been revoked. Please contact support." });
    return;
  }

  // Check if tier has expired — if so, block login
  if (user.tierExpiresAt && user.tierExpiresAt < new Date()) {
    const isFreeTrial = user.tier === "free";
    res.status(401).json({
      error: isFreeTrial
        ? "Your 30-day free trial has ended — but you can still lock in 2 years of Big Dipper Trades at the special price."
        : "Your access has expired. Visit bdt.findbettertrades.com to renew.",
      expired: true,
      expiredTier: user.tier,
    });
    return;
  }

  const token     = randomUUID();
  const expiresAt = addDays(new Date(), TOKEN_TTL_DAYS);

  await db.update(usersTable)
    .set({ sessionToken: token, sessionExpiresAt: expiresAt, lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(usersTable.email, email));

  req.log.info({ email, tier: user.tier }, "User logged in");

  res.json({
    token,
    expiresAt:     expiresAt.toISOString(),
    email:         user.email,
    tier:          user.tier,
    tierExpiresAt: user.tierExpiresAt?.toISOString() ?? null,
  });
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get("/auth/me", async (req, res) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    res.status(401).json({ error: "No token" });
    return;
  }

  const token = auth.slice(7);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.sessionToken, token));

  if (!user) {
    res.status(401).json({ error: "Invalid token" });
    return;
  }

  if (user.sessionExpiresAt && user.sessionExpiresAt < new Date()) {
    res.status(401).json({ error: "Token expired" });
    return;
  }

  // Banned — revoke session immediately
  if (user.bannedAt) {
    res.status(403).json({ error: "Your account has been suspended. Please contact support." });
    return;
  }

  const tierExpired = user.tierExpiresAt && user.tierExpiresAt < new Date();

  res.json({
    email:         user.email,
    tier:          tierExpired ? "none" : user.tier,
    tierExpiresAt: user.tierExpiresAt?.toISOString() ?? null,
    tierExpired:   Boolean(tierExpired),
  });
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
router.post("/auth/logout", async (req, res) => {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7);
    const [user] = await db.select().from(usersTable).where(eq(usersTable.sessionToken, token));
    if (user) {
      await db.update(usersTable)
        .set({ sessionToken: null, sessionExpiresAt: null, updatedAt: new Date() })
        .where(eq(usersTable.id, user.id));
    }
  }
  res.json({ ok: true });
});

export default router;
