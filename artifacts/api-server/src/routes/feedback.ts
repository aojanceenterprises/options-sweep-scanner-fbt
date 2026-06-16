import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, usersTable, feedbackTable, tickerRequestsTable } from "@workspace/db";
import type { Request } from "express";

const router: IRouter = Router();

async function getUser(req: Request) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.sessionToken, token));
  return user ?? null;
}

// ─── POST /api/feedback ───────────────────────────────────────────────────────

const FeedbackBody = z.object({
  rating:  z.number().int().min(1).max(5),
  message: z.string().min(1).max(2000),
});

router.post("/feedback", async (req, res) => {
  const user = await getUser(req);
  if (!user) { res.status(401).json({ error: "Login required" }); return; }

  const parsed = FeedbackBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid input" }); return; }

  await db.insert(feedbackTable).values({
    id:        randomUUID(),
    email:     user.email,
    firstName: user.firstName,
    rating:    parsed.data.rating,
    message:   parsed.data.message,
  });

  req.log.info({ email: user.email, rating: parsed.data.rating }, "Feedback submitted");
  res.json({ ok: true });
});

// ─── POST /api/ticker-requests ────────────────────────────────────────────────

const TickerRequestBody = z.object({
  symbol: z.string().min(1).max(10),
  notes:  z.string().max(500).optional(),
});

router.post("/ticker-requests", async (req, res) => {
  const user = await getUser(req);
  if (!user) { res.status(401).json({ error: "Login required" }); return; }
  if (user.tier !== "pro" && user.tier !== "lifetime") {
    res.status(403).json({ error: "VIP access required" }); return;
  }

  const parsed = TickerRequestBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid input" }); return; }

  const symbol = parsed.data.symbol.trim().toUpperCase();
  await db.insert(tickerRequestsTable).values({
    id:        randomUUID(),
    email:     user.email,
    firstName: user.firstName,
    symbol,
    notes:     parsed.data.notes?.trim() || null,
  });

  req.log.info({ email: user.email, symbol }, "Ticker request submitted");
  res.json({ ok: true });
});

export default router;
