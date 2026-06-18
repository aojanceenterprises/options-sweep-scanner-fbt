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

async function sendTelegramMessage(text: string, context: string): Promise<void> {
  if (process.env.NODE_ENV !== "production") {
    logger.info({ context }, "Telegram alert suppressed in dev (NODE_ENV != production)");
    return;
  }
  if (!BOT_TOKEN || !CHANNEL_ID) {
    logger.warn("Telegram not configured — skipping alert");
    return;
  }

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
      }
    );

    if (!res.ok) {
      const body = await res.text();
      logger.error({ context, status: res.status, body }, "Telegram alert failed");
    } else {
      logger.info({ context }, "Telegram alert sent");
    }
  } catch (err) {
    logger.error({ context, err }, "Telegram alert error");
  }
}

export async function sendSignalAlert(payload: SignalAlertPayload): Promise<void> {
  await sendTelegramMessage(buildEntryMessage(payload), `entry:${payload.symbol}`);
}

export async function sendTradeCloseAlert(payload: TradeCloseAlertPayload): Promise<void> {
  await sendTelegramMessage(buildCloseMessage(payload), `${payload.outcome}:${payload.symbol}`);
}
