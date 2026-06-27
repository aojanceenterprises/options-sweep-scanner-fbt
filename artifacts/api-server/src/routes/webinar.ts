import { Router, type IRouter } from "express";
import { WebinarChatBody } from "@workspace/api-zod";
import { michaelReply } from "../lib/webinar-bot";

const router: IRouter = Router();

// POST /api/webinar/chat — "Michael", the AI moderator, replies to a live attendee.
// The access link is never known to the model; see webinar-bot.ts for the guardrail.
router.post("/webinar/chat", async (req, res) => {
  const parsed = WebinarChatBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { name, message, linkDropped, history, roomContext } = parsed.data;

  try {
    const reply = await michaelReply(
      name,
      message,
      history ?? [],
      linkDropped ?? false,
      roomContext ?? [],
    );
    res.json({ reply });
  } catch (err) {
    req.log.error({ err }, "webinar chat failed");
    res
      .status(500)
      .json({ error: "Michael stepped away for a sec — try that again." });
  }
});

export default router;
