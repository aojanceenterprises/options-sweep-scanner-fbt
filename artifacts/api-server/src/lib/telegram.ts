import { logger } from "./logger";

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID;
const DASHBOARD_URL = "https://bdt.findbettertrades.com";

export interface SignalAlertPayload {
  symbol: string;
  signalType: "big" | "little" | null | undefined;
  entryPrice: number;
  takeProfit: number;
  stopLoss: number;
  tierName: string;
}

function formatPct(from: number, to: number): string {
  const pct = ((to - from) / from) * 100;
  return (pct >= 0 ? "+" : "") + pct.toFixed(1) + "%";
}

function buildMessage(payload: SignalAlertPayload): string {
  const { symbol, signalType, entryPrice, takeProfit, stopLoss, tierName } = payload;

  const label =
    signalType === "big"
      ? "🌊 Big Dipper"
      : signalType === "little"
        ? "💧 Little Dipper"
        : "📡 Signal";

  const tpPct = formatPct(entryPrice, takeProfit);
  const slPct = formatPct(entryPrice, stopLoss);

  return (
    `🎯 <b>New Signal — $${symbol}</b>\n\n` +
    `${label} just triggered  ·  <b>${tierName}</b> tier\n\n` +
    `Entry  <b>$${entryPrice.toFixed(2)}</b>\n` +
    `Target  <b>$${takeProfit.toFixed(2)}</b> <i>(${tpPct})</i>\n` +
    `Stop    <b>$${stopLoss.toFixed(2)}</b> <i>(${slPct})</i>\n\n` +
    `👉 <a href="${DASHBOARD_URL}">View live on the BDT Dashboard</a>`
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
