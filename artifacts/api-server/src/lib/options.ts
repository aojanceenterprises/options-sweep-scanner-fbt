import { logger } from "./logger";

export interface OptionSignal {
  contract: string;
  strike: number;
  expiry: string;
  optionType: "call" | "put";
  estimatedPrice: number | null;
  targetPrice: number | null;
}

function calcATMStrike(price: number): number {
  if (price < 10) return Math.round(price * 2) / 2;
  if (price < 50) return Math.round(price);
  if (price < 100) return Math.round(price / 2.5) * 2.5;
  if (price < 200) return Math.round(price / 5) * 5;
  if (price < 500) return Math.round(price / 5) * 5;
  return Math.round(price / 10) * 10;
}

function findMonthlyExpiry(minDTE = 28): Date {
  const now = new Date();
  let month = now.getMonth();
  let year = now.getFullYear();

  for (let attempt = 0; attempt < 6; attempt++) {
    const firstDay = new Date(year, month, 1);
    const dayOfWeek = firstDay.getDay();
    const daysToFirstFriday = (5 - dayOfWeek + 7) % 7;
    const thirdFriday = new Date(year, month, 1 + daysToFirstFriday + 14);
    const dte = Math.floor(
      (thirdFriday.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)
    );
    if (dte >= minDTE) return thirdFriday;
    month++;
    if (month > 11) {
      month = 0;
      year++;
    }
  }
  return new Date(now.getTime() + 35 * 24 * 60 * 60 * 1000);
}

function formatExpiryLabel(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });
}

function formatExpiryISO(date: Date): string {
  return date.toISOString().split("T")[0];
}

async function fetchYahooOptionPrice(
  symbol: string,
  strike: number,
  expiry: Date,
  optionType: "call" | "put"
): Promise<{ lastPrice: number | null; targetPrice: number | null }> {
  try {
    const epochSec = Math.floor(expiry.getTime() / 1000);
    const url = `https://query1.finance.yahoo.com/v7/finance/options/${symbol}?date=${epochSec}`;

    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json",
      },
    });

    if (!res.ok) return { lastPrice: null, targetPrice: null };

    const data = (await res.json()) as {
      optionChain?: {
        result?: {
          options?: {
            calls?: { strike: number; lastPrice?: number; bid?: number }[];
            puts?: { strike: number; lastPrice?: number; bid?: number }[];
          }[];
        }[];
      };
    };

    const chain = data.optionChain?.result?.[0];
    const contracts =
      optionType === "call"
        ? chain?.options?.[0]?.calls
        : chain?.options?.[0]?.puts;

    if (!contracts?.length) return { lastPrice: null, targetPrice: null };

    const sorted = [...contracts].sort(
      (a, b) => Math.abs(a.strike - strike) - Math.abs(b.strike - strike)
    );
    const best = sorted[0];
    const last = best?.lastPrice ?? best?.bid ?? null;
    return { lastPrice: last, targetPrice: null };
  } catch (err) {
    logger.warn({ err, symbol }, "Yahoo Finance options fetch failed");
    return { lastPrice: null, targetPrice: null };
  }
}

export async function buildOptionRecommendation(
  symbol: string,
  currentPrice: number,
  takeProfit: number
): Promise<OptionSignal | null> {
  if (!currentPrice || currentPrice <= 0) return null;

  try {
    const strike = calcATMStrike(currentPrice);
    const expiry = findMonthlyExpiry(28);
    const expiryLabel = formatExpiryLabel(expiry);
    const expiryISO = formatExpiryISO(expiry);

    const { lastPrice } = await fetchYahooOptionPrice(
      symbol,
      strike,
      expiry,
      "call"
    );

    const pctMove = (takeProfit - currentPrice) / currentPrice;
    const intrinsicAtTP = Math.max(0, takeProfit - strike);
    const targetPrice =
      lastPrice != null
        ? parseFloat((lastPrice * (1 + pctMove * 3)).toFixed(2))
        : intrinsicAtTP > 0
          ? parseFloat(intrinsicAtTP.toFixed(2))
          : null;

    const strikeStr =
      strike >= 1000
        ? `$${(strike / 1000).toFixed(1)}k`
        : `$${strike % 1 === 0 ? strike : strike.toFixed(2)}`;

    return {
      contract: `${symbol} ${strikeStr} CALL (${expiryLabel})`,
      strike,
      expiry: expiryISO,
      optionType: "call",
      estimatedPrice: lastPrice,
      targetPrice,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Option recommendation failed");
    return null;
  }
}
