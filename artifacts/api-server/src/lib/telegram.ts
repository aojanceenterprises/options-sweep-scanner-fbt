import { logger } from "./logger";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID;
const DASHBOARD_URL = "https://bdt.findbettertrades.com";

export interface SignalAlertPayload {
  symbol: string;
  signalType: "big" | "little" | null | undefined;
  tierName: string;
}

export interface TradeCloseAlertPayload {
  symbol: string;
  outcome: "tp" | "sl";
  pnlPercent: number;
  signalType: "big" | "little" | null | undefined;
  tierName: string;
}

function buildEntryMessage(payload: SignalAlertPayload): string {
  const { symbol, signalType, tierName } = payload;

  const label =
    signalType === "big"
      ? "🌊 Big Dipper"
      : signalType === "little"
        ? "💧 Little Dipper"
        : "📡 Signal";

  const tickerUrl = `${DASHBOARD_URL}/tickers/${symbol}`;

  return (
    `${label} just fired on <b>$${symbol}</b>  ·  <b>${tierName}</b> tier\n\n` +
    `Full setup, levels &amp; Outlook inside the dashboard 👇\n` +
    `<a href="${tickerUrl}">View $${symbol} on BDT →</a>`
  );
}

function buildCloseMessage(payload: TradeCloseAlertPayload): string {
  const { symbol, outcome, pnlPercent, signalType, tierName } = payload;

  const sign   = pnlPercent >= 0 ? "+" : "";
  const pnlStr = `${sign}${pnlPercent.toFixed(2)}%`;

  const label =
    signalType === "big"
      ? "Big Dipper"
      : signalType === "little"
        ? "Little Dipper"
        : "Signal";

  const tickerUrl = `${DASHBOARD_URL}/tickers/${symbol}`;

  if (outcome === "tp") {
    return (
      `✅ <b>TP Hit</b> — $${symbol} <b>${pnlStr}</b> 🎯\n` +
      `${label}  ·  <b>${tierName}</b> tier\n\n` +
      `<a href="${tickerUrl}">View trade on BDT →</a>`
    );
  } else {
    return (
      `🛑 <b>SL Hit</b> — $${symbol} <b>${pnlStr}</b>\n` +
      `${label}  ·  <b>${tierName}</b> tier\n\n` +
      `<a href="${tickerUrl}">View trade on BDT →</a>`
    );
  }
}

// Telegram rate-limits bursts (429 + retry_after). When many signals fire on the
// same scan tick (e.g. 12 at once), the excess sends get 429'd — without a retry
// the alert is silently lost (the CAT alert bug). Two layers of defense:
// 1. All sends are serialized through a single queue with a ~1.1s gap (Telegram
//    allows roughly 1 msg/sec per chat), so bursts never collide in the first place.
// 2. If a 429 still slips through, we honor Telegram's retry_after and retry.
const MAX_SEND_ATTEMPTS = 3;
const SEND_GAP_MS = 1100;

// Serialization queue: callers chain onto the tail, so messages go out one at a
// time in order regardless of how many fire-and-forget sends arrive at once.
let sendQueue: Promise<void> = Promise.resolve();

function sendTelegramMessage(text: string, context: string): Promise<void> {
  const queued = sendQueue.then(async () => {
    await sendTelegramMessageNow(text, context);
    await new Promise((r) => setTimeout(r, SEND_GAP_MS));
  });
  // The queue tail must never reject or every later send would be skipped.
  sendQueue = queued.catch(() => {});
  return queued;
}

async function sendTelegramMessageNow(text: string, context: string): Promise<void> {
  if (process.env.NODE_ENV !== "production") {
    logger.info({ context }, "Telegram alert suppressed in dev (NODE_ENV != production)");
    return;
  }
  if (!BOT_TOKEN || !CHANNEL_ID) {
    logger.warn("Telegram not configured — skipping alert");
    return;
  }

  for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: CHANNEL_ID,
            text,
            parse_mode: "HTML",
            link_preview_options: { is_disabled: true },
          }),
          // Sends are serialized through the queue, so one hung request would
          // stall EVERY later alert — bound each attempt so it can't.
          signal: AbortSignal.timeout(15_000),
        }
      );

      if (res.ok) {
        logger.info({ context, attempt }, "Telegram alert sent");
        return;
      }

      const body = await res.text();

      if (res.status === 429 && attempt < MAX_SEND_ATTEMPTS) {
        // Honor Telegram's requested backoff (seconds), with a sane bound.
        let retryAfterSec = 5;
        try {
          const parsed = JSON.parse(body) as { parameters?: { retry_after?: number } };
          if (typeof parsed.parameters?.retry_after === "number") {
            retryAfterSec = parsed.parameters.retry_after;
          }
        } catch {
          // keep default
        }
        const waitMs = Math.min(Math.max(retryAfterSec, 1), 30) * 1000 + 250;
        logger.warn({ context, attempt, waitMs }, "Telegram rate limited — retrying");
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      logger.error({ context, status: res.status, body, attempt }, "Telegram alert failed");
      return;
    } catch (err) {
      if (attempt < MAX_SEND_ATTEMPTS) {
        logger.warn({ context, attempt, err }, "Telegram alert error — retrying");
        await new Promise((r) => setTimeout(r, 1000 * attempt));
        continue;
      }
      logger.error({ context, err }, "Telegram alert error");
    }
  }
}

export async function sendSignalAlert(payload: SignalAlertPayload): Promise<void> {
  await sendTelegramMessage(buildEntryMessage(payload), `entry:${payload.symbol}`);
}

export async function sendTradeCloseAlert(payload: TradeCloseAlertPayload): Promise<void> {
  await sendTelegramMessage(buildCloseMessage(payload), `${payload.outcome}:${payload.symbol}`);
}
