import { logger } from "./logger";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";

// gemini-2.5-flash with google_search grounding lets the model look up current earnings
// dates, analyst upgrades, and recent news rather than guessing from its training cutoff.
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

export async function generateInsight(
  symbol: string,
  currentRsi: number,
  config: { oversoldLevel: number; takeProfitPct: number; stopLossPct: number },
  signalStatus: string
): Promise<string> {
  const prompt = `Search for the latest news and fundamentals on ${symbol} stock and write a punchy 3-4 sentence OUTLOOK for a trading dashboard.

Requirements — include ALL of the following if findable:
1. One juicy, specific recent catalyst (earnings beat/miss, analyst upgrade, FDA approval, contract win, new CEO, product launch, guidance raise — whatever is most interesting RIGHT NOW)
2. How many days until the next earnings report (search for "${symbol} earnings date 2026")
3. Whether any major analyst upgraded or initiated with a price target recently
4. One reason this stock could legitimately pop from here (sector tailwind, short squeeze potential, technical pattern breaking out, etc.)

Tone: sharp, confident, like a prop-desk analyst talking to a trader. No fluff. No generic phrases like "monitor closely" or "watch for." No mention of RSI, win rates, or indicators. No emojis. 3-4 sentences max.

Signal context (for tone): Dip Score ${currentRsi.toFixed(1)} vs threshold ${config.oversoldLevel} | Status: ${signalStatus.toUpperCase()}`;

  try {
    const res = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        // thinkingBudget:0 disables the reasoning step so 2.5-flash responds quickly.
        generationConfig: { maxOutputTokens: 280, temperature: 0.7, thinkingConfig: { thinkingBudget: 0 } },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      logger.warn({ status: res.status, body: errText.slice(0, 300) }, "Gemini API error");
      return fallbackInsight(symbol, currentRsi, config);
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    // google_search grounded responses may return multiple text parts — join them all.
    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    if (!text) {
      logger.warn({ symbol, json: JSON.stringify(json).slice(0, 300) }, "Gemini returned empty text");
      return fallbackInsight(symbol, currentRsi, config);
    }
    return text;
  } catch (err) {
    logger.error({ err, symbol }, "Gemini request failed");
    return fallbackInsight(symbol, currentRsi, config);
  }
}

export async function generateMoveReason(symbol: string, changePercent: number, isSector: boolean): Promise<string | null> {
  const sign = changePercent > 0 ? "up" : "down";
  const subject = isSector ? `the ${symbol} sector ETF` : `${symbol} stock`;
  const prompt = `Search for why ${subject} is ${sign} ${Math.abs(changePercent).toFixed(1)}% today. Write ONE short sentence (under 20 words) naming the specific real cause (earnings, news, upgrade/downgrade, macro data, sector rotation, etc). No fluff, no "monitor closely", no indicators/RSI mentions, no emojis. If you truly can't find a specific cause, say "No clear single catalyst found" instead of guessing.`;

  try {
    const res = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { maxOutputTokens: 100, temperature: 0.4, thinkingConfig: { thinkingBudget: 0 } },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      logger.warn({ status: res.status, body: errText.slice(0, 300), symbol }, "Gemini move-reason API error");
      return null;
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => p.text ?? "").join("").trim();
    return text || null;
  } catch (err) {
    logger.error({ err, symbol }, "Gemini move-reason request failed");
    return null;
  }
}

export async function generateEmbedOverview(
  dipZoneSectors: string[],
  primedSectors: string[],
  topStocks: string[],
): Promise<string> {
  const sectorLine =
    dipZoneSectors.length > 0
      ? `Sectors currently in the buy zone: ${dipZoneSectors.join(", ")}.`
      : primedSectors.length > 0
        ? `Sectors approaching the buy zone: ${primedSectors.join(", ")}.`
        : "No sectors are in deep pullback territory right now.";

  const stockLine = topStocks.length > 0
    ? ` Individual stocks showing setups inside those sectors include: ${topStocks.join(", ")}.`
    : "";

  const prompt = `You are writing a brief market outlook paragraph for a trading website. ${sectorLine}${stockLine}

Write 2-3 sentences giving traders a sharp, useful read on what this means for near-term market conditions and where opportunity may be emerging. 

Rules:
- Sound like a sharp prop-desk analyst, not a chatbot
- No mention of RSI, indicators, or algorithms
- No mention of AI or any tool
- No em dashes, no semicolons, no emojis
- Use plain language — "pulling back", "bouncing", "setting up", not jargon
- Be specific to the sectors named, not generic
- End with a subtle forward-looking note (what to watch)
- 2-3 sentences maximum`;

  try {
    const res = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 150, temperature: 0.6, thinkingConfig: { thinkingBudget: 0 } },
      }),
    });
    if (!res.ok) return fallbackEmbedOverview(dipZoneSectors, primedSectors);
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
    return text || fallbackEmbedOverview(dipZoneSectors, primedSectors);
  } catch {
    return fallbackEmbedOverview(dipZoneSectors, primedSectors);
  }
}

function fallbackEmbedOverview(dipZone: string[], primed: string[]): string {
  if (dipZone.length > 0) {
    return `${dipZone.slice(0, 3).join(", ")} ${dipZone.length === 1 ? "has" : "have"} pulled back into buy territory — the kind of conditions where Snapback setups historically show the highest win rates. Watch for individual stocks inside these sectors to confirm the bounce before sizing in.`;
  }
  if (primed.length > 0) {
    return `${primed.slice(0, 3).join(", ")} ${primed.length === 1 ? "is" : "are"} approaching the buy zone but not quite there yet. Markets are pulling back in a controlled way — worth watching for an acceleration that pushes these into setup territory.`;
  }
  return "Most sectors are extended near recent highs, with limited pullback setups available right now. Patience is the edge in conditions like these — wait for the dip to come to you rather than chasing.";
}

function fallbackInsight(
  symbol: string,
  currentRsi: number,
  config: { oversoldLevel: number; takeProfitPct: number; stopLossPct: number }
): string {
  return `${symbol} has pulled back hard — Dip Score at ${currentRsi.toFixed(1)}, right at the entry zone (threshold: ${config.oversoldLevel}). Historically this level is where the snap-back begins as short-term sellers exhaust. Target: +${config.takeProfitPct}%, stop: -${config.stopLossPct}%. Check earnings calendar before sizing up.`;
}
