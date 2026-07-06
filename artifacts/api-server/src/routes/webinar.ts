import { Router, type IRouter } from "express";
import { randomUUID } from "crypto";
import { eq, inArray, isNotNull, isNull, and } from "drizzle-orm";
import { WebinarChatBody } from "@workspace/api-zod";
import { michaelReply } from "../lib/webinar-bot";
import { db, webinarSessionsTable, usersTable } from "@workspace/db";

const router: IRouter = Router();

// POST /api/webinar/chat — "Michael", the AI moderator, replies to a live attendee.
// The access link is never known to the model; see webinar-bot.ts for the guardrail.
router.post("/webinar/chat", async (req, res) => {
  const parsed = WebinarChatBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { name, message, linkDropped, history, roomContext, mode, winners } = parsed.data;

  try {
    const reply = await michaelReply(
      name,
      message,
      history ?? [],
      linkDropped ?? false,
      roomContext ?? [],
      { mode, winners },
    );
    res.json({ reply });
  } catch (err) {
    req.log.error({ err }, "webinar chat failed");
    res
      .status(500)
      .json({ error: "Michael stepped away for a sec — try that again." });
  }
});

// POST /api/webinar/visit — record a unique attendee session (no auth required).
// The client generates a UUID per browser session (sessionStorage) and sends it once.
// Duplicate sessionIds are silently ignored via the UNIQUE constraint.
// Optional UTM fields are stored for source attribution in the admin funnel view.
router.post("/webinar/visit", async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const { sessionId, utmSource, utmMedium, utmCampaign, utmContent, utmTerm } = body;

  if (typeof sessionId !== "string" || sessionId.length < 8 || sessionId.length > 128) {
    res.status(400).json({ error: "sessionId required" });
    return;
  }

  function cleanUtm(v: unknown): string | null {
    if (typeof v !== "string") return null;
    const trimmed = v.trim().slice(0, 200);
    return trimmed || null;
  }

  try {
    await db
      .insert(webinarSessionsTable)
      .values({
        id: randomUUID(),
        sessionId,
        utmSource:   cleanUtm(utmSource),
        utmMedium:   cleanUtm(utmMedium),
        utmCampaign: cleanUtm(utmCampaign),
        utmContent:  cleanUtm(utmContent),
        utmTerm:     cleanUtm(utmTerm),
        affId:       cleanUtm(body.affId),
      })
      .onConflictDoNothing({ target: webinarSessionsTable.sessionId });
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "webinar visit record failed");
    res.status(500).json({ error: "Failed to record visit" });
  }
});

// GET /api/webinar/member-names — returns real user first names + last initial for social proof.
// Only free/standard users, no PII beyond "First L." format. Cached 5 min.
let memberNamesCache: { names: string[]; at: number } | null = null;
router.get("/webinar/member-names", async (_req, res) => {
  const TTL = 5 * 60 * 1000;
  if (memberNamesCache && Date.now() - memberNamesCache.at < TTL) {
    res.json({ names: memberNamesCache.names });
    return;
  }
  try {
    const rows = await db
      .select({ firstName: usersTable.firstName, lastName: usersTable.lastName })
      .from(usersTable)
      .where(and(
        inArray(usersTable.tier, ["free", "standard"]),
        isNull(usersTable.bannedAt),
        isNotNull(usersTable.firstName),
      ))
      .limit(300);

    const SAFE_NAME = /^[A-Za-zÀ-ÖØ-öø-ÿ'-]{1,30}$/;
    const names = rows
      .map(u => {
        const first = u.firstName?.trim() ?? "";
        const last  = u.lastName?.trim()  ?? "";
        if (!SAFE_NAME.test(first)) return null;
        const lastInit = SAFE_NAME.test(last) ? ` ${last[0].toUpperCase()}.` : "";
        return `${first}${lastInit}`;
      })
      .filter((n): n is string => n !== null);

    const shuffled = [...names].sort(() => Math.random() - 0.5).slice(0, 80);
    memberNamesCache = { names: shuffled, at: Date.now() };
    res.json({ names: shuffled });
  } catch (err) {
    res.json({ names: [] });
  }
});

export default router;
