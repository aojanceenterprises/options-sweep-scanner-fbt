import { logger } from "./logger";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;

export async function generateInsight(
  symbol: string,
  winRate: number,
  totalTrades: number,
  tierName: string,
  currentRsi: number,
  config: { oversoldLevel: number; takeProfitPct: number; stopLossPct: number },
  signalStatus: string
): Promise<string> {
  const prompt = `You are a concise trading analyst for B.D.T (Big Dipper Trades), a proprietary dip-entry signal system operating on 30-minute bars.

Ticker: ${symbol}
Dip Index: ${currentRsi.toFixed(1)} (entry threshold: ${config.oversoldLevel})
Tier: ${tierName} (${totalTrades} trades, ${winRate.toFixed(1)}% win rate)
Target: +${config.takeProfitPct}% | Stop: -${config.stopLossPct}%
Signal Status: ${signalStatus}

Write a sharp, professional 2-3 sentence insight about this ticker's BDT setup potential. Focus on the Dip Index position relative to the threshold, the tier quality, and what traders should watch for. Be direct and technical. Do not mention RSI. No emojis. No generic advice.`;

  try {
    const res = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 150, temperature: 0.7 },
      }),
    });

    if (!res.ok) {
      logger.warn({ status: res.status }, "Gemini API error");
      return fallbackInsight(symbol, winRate, tierName, signalStatus);
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text ?? fallbackInsight(symbol, winRate, tierName, signalStatus);
  } catch (err) {
    logger.error({ err, symbol }, "Gemini request failed");
    return fallbackInsight(symbol, winRate, tierName, signalStatus);
  }
}

function fallbackInsight(symbol: string, winRate: number, tierName: string, signalStatus: string): string {
  if (signalStatus === "active") {
    return `${symbol} has an active BDT signal. With a ${winRate.toFixed(1)}% historical win rate at ${tierName} tier, this setup meets all entry criteria. Monitor entry, stop loss, and take profit levels closely.`;
  }
  if (signalStatus === "watching") {
    return `${symbol} Dip Index is approaching the entry threshold — a BDT setup may be imminent. The ${tierName} tier rating reflects ${winRate.toFixed(1)}% historical accuracy on this strategy.`;
  }
  return `${symbol} is in a waiting phase with no active signal. At ${tierName} tier, this ticker has shown ${winRate.toFixed(1)}% accuracy when BDT conditions are met on the 30-minute timeframe.`;
}
