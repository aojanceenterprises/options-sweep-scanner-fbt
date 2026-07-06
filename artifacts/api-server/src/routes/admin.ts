import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { randomUUID } from "crypto";
import { eq, desc, or, ilike, sql, isNotNull } from "drizzle-orm";
import { db, usersTable, webhookEventsTable, signalsTable, feedbackTable, tickerRequestsTable, dynamicTickersTable, webinarSessionsTable } from "@workspace/db";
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
      id:             usersTable.id,
      email:          usersTable.email,
      firstName:      usersTable.firstName,
      lastName:       usersTable.lastName,
      phone:          usersTable.phone,
      tier:           usersTable.tier,
      tierExpiresAt:  usersTable.tierExpiresAt,
      referralSource: usersTable.referralSource,
      lastLoginAt:    usersTable.lastLoginAt,
      bannedAt:       usersTable.bannedAt,
      freeTrialUsedAt: usersTable.freeTrialUsedAt,
      createdAt:      usersTable.createdAt,
      updatedAt:      usersTable.updatedAt,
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

// ─── PATCH /api/admin/users/:email/reset-trial ───────────────────────────────
// Clears freeTrialUsedAt so this email can receive one more free 30-day trial
// via a bare opt-in. Manual override only — never happens automatically.

router.patch("/admin/users/:email/reset-trial", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email)).toLowerCase().trim();

  await db.update(usersTable)
    .set({ freeTrialUsedAt: null, updatedAt: new Date() })
    .where(eq(usersTable.email, email));

  await db.insert(webhookEventsTable).values({
    id: randomUUID(), email, event: "admin-reset-trial", source: "admin",
  });

  res.json({ ok: true, email });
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

// ─── GET /api/admin/stats/signups ─────────────────────────────────────────────
// ?range=7d|14d|30d|60d|1y  (default 30d)

router.get("/admin/stats/signups", requireAdmin, async (req, res) => {
  const range = typeof req.query.range === "string" ? req.query.range : "30d";
  const days  = range === "1y" ? 365 : range === "60d" ? 60 : range === "14d" ? 14 : range === "7d" ? 7 : 30;

  const since = new Date();
  since.setDate(since.getDate() - days);

  const [dailyRows, breakdownRows] = await Promise.all([
    db.execute(sql`
      SELECT
        (created_at AT TIME ZONE 'America/New_York')::date AS day,
        tier,
        count(*)::int AS cnt
      FROM users
      WHERE created_at >= ${since}
      GROUP BY 1, 2
      ORDER BY 1
    `),
    db.execute(sql`
      SELECT tier, count(*)::int AS cnt
      FROM users
      WHERE banned_at IS NULL
      GROUP BY tier
    `),
  ]);

  const dateMap: Record<string, Record<string, number>> = {};
  for (const row of dailyRows.rows as Record<string, unknown>[]) {
    const dayStr = row.day instanceof Date
      ? row.day.toISOString().split("T")[0]!
      : String(row.day).split("T")[0]!;
    if (!dateMap[dayStr]) dateMap[dayStr] = {};
    dateMap[dayStr]![String(row.tier)] = Number(row.cnt);
  }

  const series: { date: string; free: number; standard: number; pro: number; lifetime: number }[] = [];
  for (let i = days; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dayStr = d.toISOString().split("T")[0]!;
    series.push({
      date:     dayStr,
      free:     dateMap[dayStr]?.["free"]     ?? 0,
      standard: dateMap[dayStr]?.["standard"] ?? 0,
      pro:      dateMap[dayStr]?.["pro"]      ?? 0,
      lifetime: dateMap[dayStr]?.["lifetime"] ?? 0,
    });
  }

  const bdMap: Record<string, number> = {};
  for (const row of breakdownRows.rows as Record<string, unknown>[]) {
    bdMap[String(row.tier)] = Number(row.cnt);
  }
  const total = Object.values(bdMap).reduce((a, b) => a + b, 0);

  res.json({
    series,
    breakdown: {
      free:     bdMap["free"]     ?? 0,
      standard: bdMap["standard"] ?? 0,
      pro:      bdMap["pro"]      ?? 0,
      lifetime: bdMap["lifetime"] ?? 0,
      total,
    },
  });
});

// ─── GET /api/admin/stats/webinar ────────────────────────────────────────────
// ?range=7d|14d|30d|90d  (default 30d)
// ?from=YYYY-MM-DD&to=YYYY-MM-DD  (custom range, takes priority over range)
// Returns daily attendees + daily new users (free / paid) for the funnel view.

router.get("/admin/stats/webinar", requireAdmin, async (req, res) => {
  let since: Date;
  let days: number;

  const fromParam = typeof req.query.from === "string" ? req.query.from : "";
  const toParam   = typeof req.query.to   === "string" ? req.query.to   : "";

  if (fromParam && toParam) {
    const fromDate = new Date(fromParam + "T00:00:00Z");
    const toDate   = new Date(toParam   + "T23:59:59Z");
    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
      res.status(400).json({ error: "Invalid from/to date" });
      return;
    }
    days  = Math.max(1, Math.ceil((toDate.getTime() - fromDate.getTime()) / 86_400_000));
    since = fromDate;
  } else {
    const range = typeof req.query.range === "string" ? req.query.range : "30d";
    days  = range === "90d" ? 90 : range === "14d" ? 14 : range === "7d" ? 7 : 30;
    since = new Date();
    since.setDate(since.getDate() - days);
  }

  const [visitorRows, userRows] = await Promise.all([
    db.execute(sql`
      SELECT (visited_at AT TIME ZONE 'America/New_York')::date AS day, count(*)::int AS cnt
      FROM webinar_sessions
      WHERE visited_at >= ${since}
      GROUP BY 1
      ORDER BY 1
    `),
    db.execute(sql`
      SELECT
        (created_at AT TIME ZONE 'America/New_York')::date AS day,
        tier,
        count(*)::int AS cnt
      FROM users
      WHERE created_at >= ${since}
        AND tier != 'none'
        AND banned_at IS NULL
      GROUP BY 1, 2
      ORDER BY 1
    `),
  ]);

  const visMap: Record<string, number> = {};
  for (const row of visitorRows.rows as Record<string, unknown>[]) {
    const d = row.day instanceof Date
      ? row.day.toISOString().split("T")[0]!
      : String(row.day).split("T")[0]!;
    visMap[d] = Number(row.cnt);
  }

  const userMap: Record<string, Record<string, number>> = {};
  for (const row of userRows.rows as Record<string, unknown>[]) {
    const d = row.day instanceof Date
      ? row.day.toISOString().split("T")[0]!
      : String(row.day).split("T")[0]!;
    if (!userMap[d]) userMap[d] = {};
    userMap[d]![String(row.tier)] = Number(row.cnt);
  }

  const series: { date: string; visitors: number; free: number; standard: number; pro: number; lifetime: number; paid: number }[] = [];
  for (let i = days; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dayStr = d.toISOString().split("T")[0]!;
    const tiers = userMap[dayStr] ?? {};
    const standard = tiers["standard"] ?? 0;
    const pro       = tiers["pro"]      ?? 0;
    const lifetime  = tiers["lifetime"] ?? 0;
    series.push({
      date:     dayStr,
      visitors: visMap[dayStr] ?? 0,
      free:     tiers["free"] ?? 0,
      standard,
      pro,
      lifetime,
      paid:     standard + pro + lifetime,
    });
  }

  const totalVisitors  = Object.values(visMap).reduce((a, b) => a + b, 0);
  const totalFree      = series.reduce((a, b) => a + b.free, 0);
  const totalStandard  = series.reduce((a, b) => a + b.standard, 0);
  const totalPro       = series.reduce((a, b) => a + b.pro, 0);
  const totalLifetime  = series.reduce((a, b) => a + b.lifetime, 0);
  const totalPaid      = totalStandard + totalPro + totalLifetime;

  function pct(n: number) {
    return totalVisitors > 0 ? +((n / totalVisitors) * 100).toFixed(1) : 0;
  }

  // Attribution — webinar sessions + webhook conversions joined per utm_source
  const attrRows = await db.execute(sql`
    WITH webinar_by_source AS (
      SELECT
        coalesce(utm_source, '(direct)') AS source,
        count(*)::int AS sessions
      FROM webinar_sessions
      WHERE visited_at >= ${since}
      GROUP BY 1
    ),
    -- Only count webhook events for real users (INNER JOIN filters out test/sandbox events).
    -- DISTINCT ON (email, tier) keeps only the first event per person per tier.
    deduped_conversions AS (
      SELECT DISTINCT ON (we.email, we.tier)
        we.email,
        we.tier,
        coalesce(
          we.raw_payload::jsonb -> 'data' -> 'contact' -> 'custom_attributes' ->> 'utm_source',
          we.raw_payload::jsonb -> 'data' -> 'visits' -> 'last_visit_with_utm' ->> 'utm_source',
          we.raw_payload::jsonb ->> 'utm_source',
          '(direct)'
        ) AS source
      FROM webhook_events we
      INNER JOIN users u ON lower(u.email) = lower(we.email) AND u.banned_at IS NULL
      WHERE we.created_at >= ${since}
        AND we.event IN ('purchase', 'optin')
        AND we.raw_payload IS NOT NULL
        AND we.tier IS NOT NULL
        AND we.tier != 'none'
      ORDER BY we.email, we.tier, we.created_at
    ),
    conversions_by_source AS (
      SELECT source, tier, count(*)::int AS cnt
      FROM deduped_conversions
      GROUP BY 1, 2
    )
    SELECT
      coalesce(w.source, c.source)                                                   AS source,
      coalesce(w.sessions, 0)                                                        AS sessions,
      coalesce(sum(CASE WHEN c.tier = 'free'     THEN c.cnt ELSE 0 END), 0)         AS free_cnt,
      coalesce(sum(CASE WHEN c.tier = 'standard' THEN c.cnt ELSE 0 END), 0)         AS standard_cnt,
      coalesce(sum(CASE WHEN c.tier = 'pro'      THEN c.cnt ELSE 0 END), 0)         AS pro_cnt,
      coalesce(sum(CASE WHEN c.tier = 'lifetime' THEN c.cnt ELSE 0 END), 0)         AS lifetime_cnt,
      coalesce(sum(CASE WHEN c.tier != 'free'    THEN c.cnt ELSE 0 END), 0)         AS paid_cnt
    FROM webinar_by_source w
    FULL OUTER JOIN conversions_by_source c ON w.source = c.source
    GROUP BY 1, 2
    ORDER BY 7 DESC, 2 DESC
    LIMIT 30
  `);

  const attribution = (attrRows.rows as Record<string, unknown>[]).map(r => ({
    source:   String(r.source),
    sessions: Number(r.sessions),
    free:     Number(r.free_cnt),
    standard: Number(r.standard_cnt),
    pro:      Number(r.pro_cnt),
    lifetime: Number(r.lifetime_cnt),
    paid:     Number(r.standard_cnt) + Number(r.pro_cnt) + Number(r.lifetime_cnt),
  }));

  res.json({
    series,
    summary: {
      visitors:        totalVisitors,
      freeSignups:     totalFree,
      standardSignups: totalStandard,
      proSignups:      totalPro,
      lifetimeSignups: totalLifetime,
      paidSignups:     totalPaid,
      freeConvPct:     pct(totalFree),
      standardConvPct: pct(totalStandard),
      proConvPct:      pct(totalPro),
      lifetimeConvPct: pct(totalLifetime),
      paidConvPct:     pct(totalPaid),
    },
    attribution,
  });
});

// ─── GET /api/admin/stats/marketing ──────────────────────────────────────────
// Extra marketing-relevant stats not covered by the funnel/attribution view:
// refund health, trial pipeline, active users, feedback, ticker demand, and
// signal performance you can use as social proof in marketing copy.

router.get("/admin/stats/marketing", requireAdmin, async (_req, res) => {
  const now = new Date();
  const in7d = addDays(now, 7);
  const dayAgo = addDays(now, -1);
  const weekAgo = addDays(now, -7);
  const monthAgo = addDays(now, -30);

  const [
    refundRows,
    expiringSoonRows,
    expiredUnconvertedRows,
    activeUserRows,
    feedbackRows,
    topTickerRows,
    signalRows,
    bestTickerRows,
  ] = await Promise.all([
    // Refunds vs purchases by source (quality-of-traffic signal for ad spend)
    db.execute(sql`
      SELECT
        coalesce(source, '(direct)') AS source,
        count(*) FILTER (WHERE event = 'purchase')::int AS purchases,
        count(*) FILTER (WHERE event = 'refund')::int   AS refunds
      FROM webhook_events
      WHERE event IN ('purchase', 'refund')
      GROUP BY 1
      HAVING count(*) FILTER (WHERE event = 'purchase') > 0
      ORDER BY 3 DESC, 2 DESC
      LIMIT 15
    `),
    // Paid users whose access expires within 7 days — retention/renewal targets
    db.select({ email: usersTable.email, tier: usersTable.tier, tierExpiresAt: usersTable.tierExpiresAt })
      .from(usersTable)
      .where(sql`${usersTable.tierExpiresAt} IS NOT NULL AND ${usersTable.tierExpiresAt} BETWEEN now() AND ${in7d} AND ${usersTable.tier} != 'none' AND ${usersTable.bannedAt} IS NULL`),
    // Free trials that already ended without upgrading — win-back targets
    db.select({ email: usersTable.email, tierExpiresAt: usersTable.tierExpiresAt })
      .from(usersTable)
      .where(sql`${usersTable.tier} = 'free' AND ${usersTable.tierExpiresAt} IS NOT NULL AND ${usersTable.tierExpiresAt} < now() AND ${usersTable.bannedAt} IS NULL`),
    // Active users (DAU/WAU/MAU) from last login
    db.execute(sql`
      SELECT
        count(*) FILTER (WHERE last_login_at >= ${dayAgo})::int   AS dau,
        count(*) FILTER (WHERE last_login_at >= ${weekAgo})::int  AS wau,
        count(*) FILTER (WHERE last_login_at >= ${monthAgo})::int AS mau
      FROM users
      WHERE banned_at IS NULL AND tier != 'none'
    `),
    // Feedback rating summary — social proof material
    db.execute(sql`
      SELECT
        count(*)::int AS cnt,
        coalesce(avg(rating), 0)::float AS avg_rating,
        count(*) FILTER (WHERE rating = 5)::int AS r5,
        count(*) FILTER (WHERE rating = 4)::int AS r4,
        count(*) FILTER (WHERE rating = 3)::int AS r3,
        count(*) FILTER (WHERE rating = 2)::int AS r2,
        count(*) FILTER (WHERE rating = 1)::int AS r1
      FROM feedback
    `),
    // Most-requested tickers — tells you what to feature in content/marketing
    db.execute(sql`
      SELECT symbol, count(*)::int AS cnt, count(*) FILTER (WHERE approved_at IS NOT NULL)::int AS approved_cnt
      FROM ticker_requests
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 10
    `),
    // Live signal win rate (last 30d) — usable as a marketing headline stat
    db.execute(sql`
      SELECT
        count(*)::int AS completed,
        count(*) FILTER (WHERE status = 'won')::int AS wins
      FROM signals
      WHERE source = 'live' AND status IN ('won', 'lost') AND entry_time >= ${monthAgo}
    `),
    // Best-performing ticker in the last 30d (min 3 completed trades) — for social proof
    db.execute(sql`
      SELECT
        symbol,
        count(*)::int AS completed,
        count(*) FILTER (WHERE status = 'won')::int AS wins
      FROM signals
      WHERE source = 'live' AND status IN ('won', 'lost') AND entry_time >= ${monthAgo}
      GROUP BY 1
      HAVING count(*) >= 3
      ORDER BY (count(*) FILTER (WHERE status = 'won'))::float / count(*) DESC
      LIMIT 1
    `),
  ]);

  const refundsBySource = (refundRows.rows as Record<string, unknown>[]).map(r => ({
    source:    String(r.source),
    purchases: Number(r.purchases),
    refunds:   Number(r.refunds),
    refundRatePct: Number(r.purchases) > 0 ? +((Number(r.refunds) / Number(r.purchases)) * 100).toFixed(1) : 0,
  }));
  const totalPurchases = refundsBySource.reduce((a, b) => a + b.purchases, 0);
  const totalRefunds   = refundsBySource.reduce((a, b) => a + b.refunds, 0);

  const activeUsers = (activeUserRows.rows[0] ?? { dau: 0, wau: 0, mau: 0 }) as Record<string, unknown>;
  const fb = (feedbackRows.rows[0] ?? {}) as Record<string, unknown>;
  const sig = (signalRows.rows[0] ?? { completed: 0, wins: 0 }) as Record<string, unknown>;
  const bestTicker = (bestTickerRows.rows[0] ?? null) as Record<string, unknown> | null;

  res.json({
    refunds: {
      totalPurchases,
      totalRefunds,
      refundRatePct: totalPurchases > 0 ? +((totalRefunds / totalPurchases) * 100).toFixed(1) : 0,
      bySource: refundsBySource,
    },
    trialPipeline: {
      expiringSoon: (expiringSoonRows as { email: string; tier: string; tierExpiresAt: Date | null }[]).map(r => ({
        email: r.email, tier: r.tier, tierExpiresAt: r.tierExpiresAt,
      })),
      expiredUnconverted: (expiredUnconvertedRows as { email: string; tierExpiresAt: Date | null }[]).map(r => ({
        email: r.email, tierExpiresAt: r.tierExpiresAt,
      })),
    },
    activeUsers: {
      dau: Number(activeUsers.dau ?? 0),
      wau: Number(activeUsers.wau ?? 0),
      mau: Number(activeUsers.mau ?? 0),
    },
    feedback: {
      count: Number(fb.cnt ?? 0),
      avgRating: +(Number(fb.avg_rating ?? 0)).toFixed(2),
      distribution: {
        5: Number(fb.r5 ?? 0), 4: Number(fb.r4 ?? 0), 3: Number(fb.r3 ?? 0),
        2: Number(fb.r2 ?? 0), 1: Number(fb.r1 ?? 0),
      },
    },
    topRequestedTickers: (topTickerRows.rows as Record<string, unknown>[]).map(r => ({
      symbol: String(r.symbol), count: Number(r.cnt), approved: Number(r.approved_cnt),
    })),
    signalPerformance: {
      completed30d: Number(sig.completed ?? 0),
      wins30d: Number(sig.wins ?? 0),
      winRatePct30d: Number(sig.completed ?? 0) > 0 ? +((Number(sig.wins ?? 0) / Number(sig.completed ?? 0)) * 100).toFixed(1) : null,
      bestTicker: bestTicker ? {
        symbol: String(bestTicker.symbol),
        completed: Number(bestTicker.completed),
        wins: Number(bestTicker.wins),
        winRatePct: +((Number(bestTicker.wins) / Number(bestTicker.completed)) * 100).toFixed(1),
      } : null,
    },
  });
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
