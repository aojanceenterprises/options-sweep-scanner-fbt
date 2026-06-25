import { logger } from "./logger";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;

export async function generateInsight(
  symbol: string,
  currentRsi: number,
  config: { oversoldLevel: number; takeProfitPct: number; stopLossPct: number },
  signalStatus: string
): Promise<string> {
  const prompt = `You are a sharp market analyst for B.D.T (Big Dipper Trades). Write a punchy, INTERESTING 3-4 sentence company outlook for ${symbol}.

Signal context: Dip Score ${currentRsi.toFixed(1)} (entry zone ≤${config.oversoldLevel}) | Target: +${config.takeProfitPct}% | Signal: ${signalStatus.toUpperCase()}

Cover: what this company actually does and what makes it interesting right now, any upcoming earnings or known catalyst in the next 30-60 days, a recent analyst upgrade or notable news item if applicable, and one specific reason this stock could pop from current levels. Use your training knowledge about the company. Be specific and engaging — traders want to know WHY this name is worth watching right now. Do not mention RSI, win rate, percentages, tier, or generic trading advice. No emojis.`;

  try {
    const res = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 220, temperature: 0.75 },
      }),
    });

    if (!res.ok) {
      logger.warn({ status: res.status }, "Gemini API error");
      return fallbackInsight(symbol, currentRsi, config);
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text ?? fallbackInsight(symbol, currentRsi, config);
  } catch (err) {
    logger.error({ err, symbol }, "Gemini request failed");
    return fallbackInsight(symbol, currentRsi, config);
  }
}

function fallbackInsight(
  symbol: string,
  currentRsi: number,
  config: { oversoldLevel: number; takeProfitPct: number; stopLossPct: number }
): string {
  return `${symbol} is showing a deep dip reading of ${currentRsi.toFixed(1)} — well into the entry zone (threshold: ${config.oversoldLevel}). This type of compressed momentum on the 30-minute chart often precedes a sharp snap-back as selling pressure exhausts. Watch for price to hold the stop floor and target the +${config.takeProfitPct}% recovery level.`;
}
