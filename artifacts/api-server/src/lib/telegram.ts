import { logger } from "./logger";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID;
const DASHBOARD_URL = "https://bdt.findbettertrades.com";

export interface SignalAlertPayload {
  symbol: string;
  signalType: "big" | "little" | null | undefined;
  tierName: string;
}

function buildMessage(payload: SignalAlertPayload): string {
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
    `Full setup, levels &amp; AI insight inside the dashboard 👇\n` +
    `<a href="${tickerUrl}">View $${symbol} on BDT →</a>`
  );
}

export async function sendSignalAlert(payload: SignalAlertPayload): Promise<void> {
  if (!BOT_TOKEN || !CHANNEL_ID) {
    logger.warn("Telegram not configured — skipping alert");
    return;
  }

  const text = buildMessage(payload);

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
      logger.error({ symbol: payload.symbol, status: res.status, body }, "Telegram alert failed");
    } else {
      logger.info({ symbol: payload.symbol }, "Telegram alert sent");
    }
  } catch (err) {
    logger.error({ symbol: payload.symbol, err }, "Telegram alert error");
  }
}
