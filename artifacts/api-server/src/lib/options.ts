import { logger } from "./logger";

export interface OptionSignal {
  contract: string;
  strike: number;
  expiry: string;
  optionType: "call" | "put";
  estimatedGainPct: number | null;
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

/**
 * Estimates the percentage gain on an ATM ~30 DTE call option if stock hits TP.
 *
 * No external data sources used — all derived from Polygon stock data.
 *
 * Model:
 *  - ATM call delta ≈ 0.50
 *  - ATM 30 DTE option premium estimate ≈ stock_price × 0.03 (typical 3% of spot)
 *  - Option move to TP ≈ delta × (TP − entry_price)
 *  - Est. gain % = option_move / estimated_premium × 100
 */
function estimateCallGainPct(
  currentPrice: number,
  takeProfit: number,
  strike: number
): number | null {
  if (currentPrice <= 0) return null;

  const DELTA = 0.50;
  const PREMIUM_PCT = 0.03;

  const estimatedPremium = currentPrice * PREMIUM_PCT;
  if (estimatedPremium <= 0) return null;

  const stockMoveToTP = takeProfit - currentPrice;
  const optionGainDollars = DELTA * stockMoveToTP;
  const gainPct = (optionGainDollars / estimatedPremium) * 100;

  return parseFloat(gainPct.toFixed(1));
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

    const estimatedGainPct = estimateCallGainPct(currentPrice, takeProfit, strike);

    const strikeStr =
      strike >= 1000
        ? `$${(strike / 1000).toFixed(1)}k`
        : `$${strike % 1 === 0 ? strike : strike.toFixed(2)}`;

    return {
      contract: `${symbol} ${strikeStr} CALL (${expiryLabel})`,
      strike,
      expiry: expiryISO,
      optionType: "call",
      estimatedGainPct,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Option recommendation failed");
    return null;
  }
}
