import { logger } from "./logger";

export interface OptionSignal {
  contract: string;
  strike: number;
  expiry: string;
  optionType: "call" | "put";
  estimatedGainPct: number | null;
}

// ---------------------------------------------------------------------------
// Volatility assumptions by ticker (annualized, based on typical behavior)
// No external data — these are fixed calibrated estimates per asset category
// ---------------------------------------------------------------------------
const VOL_MAP: Record<string, number> = {
  // Broad market ETFs — low vol
  SPY: 0.15, QQQ: 0.18, IWM: 0.20, DIA: 0.15,
  // Commodity / Gold ETF
  GLD: 0.16,
  // Sector ETFs — moderate vol
  XLB: 0.20, XLC: 0.20, XLD: 0.20, XLE: 0.25,
  XLF: 0.22, XLK: 0.20, XLU: 0.18, XLV: 0.20, XLY: 0.22,
  // Stable large caps
  KO: 0.20, WMT: 0.22, V: 0.22, JPM: 0.25,
  PGR: 0.28, LLY: 0.30, COST: 0.25,
  // Blue-chip tech
  AAPL: 0.28, MSFT: 0.28, GOOG: 0.30, AMZN: 0.32, META: 0.35,
  INTC: 0.40, BABA: 0.40,
  // Growth tech
  NFLX: 0.38, CRM: 0.35, CRWD: 0.45, UBER: 0.40,
  SHOP: 0.45, ARM: 0.55, ZM: 0.45, DDOG: 0.50,
  // High-beta / semi
  NVDA: 0.50, AMD: 0.55, MU: 0.50, PLTR: 0.60, TSLA: 0.65,
  SNOW: 0.55, SMCI: 0.70,
  // High-vol / speculative
  COIN: 0.80, MSTR: 0.90, HOOD: 0.75, SQ: 0.60,
  RBLX: 0.65, SOFI: 0.70, RIVN: 0.80, MARA: 0.95, ROKU: 0.70,
};

const DEFAULT_VOL = 0.35;

function estimateVol(symbol: string): number {
  return VOL_MAP[symbol] ?? DEFAULT_VOL;
}

// ---------------------------------------------------------------------------
// Math helpers
// ---------------------------------------------------------------------------

/** Cumulative standard normal distribution (Horner's method approximation) */
function normCDF(x: number): number {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + p * ax);
  const y = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

/** Standard normal PDF */
function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

interface BSResult {
  price: number;
  delta: number;
  thetaPerDay: number; // always negative (decay)
}

/**
 * Black-Scholes European call price + Greeks.
 * T = time to expiry in years.
 * Returns null if inputs are degenerate.
 */
function blackScholesCall(
  S: number,  // stock price
  K: number,  // strike
  T: number,  // time to expiry (years)
  r: number,  // risk-free rate
  sigma: number // annualized vol
): BSResult | null {
  if (S <= 0 || K <= 0 || T <= 0 || sigma <= 0) return null;

  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;

  const Nd1 = normCDF(d1);
  const Nd2 = normCDF(d2);
  const nd1 = normPDF(d1);

  const price = S * Nd1 - K * Math.exp(-r * T) * Nd2;
  const delta = Nd1;
  // Theta: annualized → divide by 365 for daily
  const thetaAnnual =
    -(S * nd1 * sigma) / (2 * sqrtT) - r * K * Math.exp(-r * T) * Nd2;
  const thetaPerDay = thetaAnnual / 365;

  return { price, delta, thetaPerDay };
}

// ---------------------------------------------------------------------------
// Strike & expiry helpers
// ---------------------------------------------------------------------------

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
    const daysToFirstFriday = (5 - firstDay.getDay() + 7) % 7;
    const thirdFriday = new Date(year, month, 1 + daysToFirstFriday + 14);
    const dte = Math.floor(
      (thirdFriday.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)
    );
    if (dte >= minDTE) return thirdFriday;
    month++;
    if (month > 11) { month = 0; year++; }
  }
  return new Date(now.getTime() + 35 * 24 * 60 * 60 * 1000);
}

function formatExpiryLabel(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "2-digit", day: "2-digit", year: "numeric",
  });
}

function formatExpiryISO(date: Date): string {
  return date.toISOString().split("T")[0];
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Builds an option recommendation with an estimated % gain at TP.
 *
 * Model:
 *  - Strike: nearest ATM rounded to standard increment
 *  - Expiry: next monthly (3rd Friday, ≥28 DTE)
 *  - Volatility: per-ticker calibrated assumption (no external data)
 *  - Premium: Black-Scholes call price
 *  - Delta gain: BS delta × (TP − entry)
 *  - Theta drag: daily theta × HOLD_DAYS (Snapback avg hold ≈ 2 days)
 *  - Net gain %: (delta_gain − theta_drag) / premium × 100
 *
 * All math derived from Polygon stock price — no exchange data redistributed.
 */
export async function buildOptionRecommendation(
  symbol: string,
  currentPrice: number,
  takeProfit: number
): Promise<OptionSignal | null> {
  if (!currentPrice || currentPrice <= 0) return null;

  try {
    const K = calcATMStrike(currentPrice);
    const expiry = findMonthlyExpiry(28);
    const T = (expiry.getTime() - Date.now()) / (365.25 * 24 * 60 * 60 * 1000);
    const r = 0.045; // risk-free rate (approx Fed funds rate)
    const sigma = estimateVol(symbol);

    const bs = blackScholesCall(currentPrice, K, T, r, sigma);
    if (!bs || bs.price <= 0) return null;

    // Assume Snapback signals play out in ~2 trading days on average
    const HOLD_DAYS = 2;
    const deltaGain = bs.delta * (takeProfit - currentPrice);
    const thetaDrag = Math.abs(bs.thetaPerDay) * HOLD_DAYS;
    const netGainDollars = deltaGain - thetaDrag;
    const estimatedGainPct = parseFloat(((netGainDollars / bs.price) * 100).toFixed(1));

    const strikeStr =
      K >= 1000
        ? `$${(K / 1000).toFixed(1)}k`
        : `$${K % 1 === 0 ? K : K.toFixed(2)}`;

    return {
      contract: `${symbol} ${strikeStr} CALL (${formatExpiryLabel(expiry)})`,
      strike: K,
      expiry: formatExpiryISO(expiry),
      optionType: "call",
      estimatedGainPct,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Option recommendation failed");
    return null;
  }
}
