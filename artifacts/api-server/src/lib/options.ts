import { logger } from "./logger";
import { fetchATMOptionSnapshot } from "./polygon";

export interface OptionSignal {
  contract: string;
  strike: number;
  expiry: string;
  optionType: "call" | "put";
  estimatedGainPct: number | null;
  estimatedCurrentPrice: number | null;
  dataSource: "polygon" | "black-scholes";
}

// ---------------------------------------------------------------------------
// Black-Scholes fallback — calibrated per-ticker volatility assumptions
// ---------------------------------------------------------------------------

const VOL_MAP: Record<string, number> = {
  SPY: 0.15, QQQ: 0.18, IWM: 0.20, DIA: 0.15,
  GLD: 0.16,
  XLB: 0.20, XLC: 0.20, XLD: 0.20, XLE: 0.25,
  XLF: 0.22, XLK: 0.20, XLU: 0.18, XLV: 0.20, XLY: 0.22,
  KO: 0.20, WMT: 0.22, V: 0.22, JPM: 0.25,
  PGR: 0.28, LLY: 0.30, COST: 0.25,
  AAPL: 0.28, MSFT: 0.28, GOOG: 0.30, AMZN: 0.32, META: 0.35,
  INTC: 0.40, BABA: 0.40,
  NFLX: 0.38, CRM: 0.35, CRWD: 0.45, UBER: 0.40,
  SHOP: 0.45, ARM: 0.55, ZM: 0.45, DDOG: 0.50,
  NVDA: 0.50, AMD: 0.55, MU: 0.50, PLTR: 0.60, TSLA: 0.65,
  SNOW: 0.55, SMCI: 0.70,
  COIN: 0.80, MSTR: 0.90, HOOD: 0.75, SQ: 0.60,
  RBLX: 0.65, SOFI: 0.70, RIVN: 0.80, MARA: 0.95, ROKU: 0.70,
};

function normCDF(x: number): number {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + p * ax);
  const y = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function blackScholesCall(S: number, K: number, T: number, r: number, sigma: number) {
  if (S <= 0 || K <= 0 || T <= 0 || sigma <= 0) return null;
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const Nd1 = normCDF(d1), Nd2 = normCDF(d2), nd1 = normPDF(d1);
  const price = S * Nd1 - K * Math.exp(-r * T) * Nd2;
  const delta = Nd1;
  const thetaPerDay = (-(S * nd1 * sigma) / (2 * sqrtT) - r * K * Math.exp(-r * T) * Nd2) / 365;
  return { price, delta, thetaPerDay };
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
  let month = now.getMonth(), year = now.getFullYear();
  for (let attempt = 0; attempt < 6; attempt++) {
    const firstDay = new Date(year, month, 1);
    const daysToFirstFriday = (5 - firstDay.getDay() + 7) % 7;
    const thirdFriday = new Date(year, month, 1 + daysToFirstFriday + 14);
    const dte = Math.floor((thirdFriday.getTime() - now.getTime()) / 86400000);
    if (dte >= minDTE) return thirdFriday;
    month++; if (month > 11) { month = 0; year++; }
  }
  return new Date(now.getTime() + 35 * 86400000);
}

function strikeLabel(strike: number): string {
  if (strike >= 1000) return `$${(strike / 1000).toFixed(1)}k`;
  return `$${strike % 1 === 0 ? strike : strike.toFixed(2)}`;
}

function expiryLabel(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Builds an option recommendation with an estimated real-time price and gain %.
 *
 * Primary model (Polygon Options Starter):
 *   Fetches the ATM call snapshot to get real implied volatility (IV) from the
 *   options market plus the current underlying stock price (both real-time from
 *   Polygon). Then runs Black-Scholes with those two real inputs to compute:
 *     price_now  = BS(S=current_stock, K, T, r, σ=polygon_IV)
 *     price_at_tp = BS(S=take_profit,  K, T, r, σ=polygon_IV)
 *     gain%      = (price_at_tp − price_now) / price_now × 100
 *
 *   NOTE: We intentionally do NOT use day.close + delta-adjust. Polygon's
 *   underlying_asset.price is real-time, so the delta adjustment collapses to
 *   zero and day.close (yesterday's option close) is returned unchanged.
 *   Using real IV + B-S is far more accurate and self-consistent.
 *
 * Fallback model (Black-Scholes with calibrated vol):
 *   Uses per-ticker assumed vol when Polygon returns no IV.
 */
export async function buildOptionRecommendation(
  symbol: string,
  currentPrice: number,
  takeProfit: number
): Promise<OptionSignal | null> {
  if (!currentPrice || currentPrice <= 0) return null;

  // ── Primary: Polygon real IV + Black-Scholes ─────────────────────────────
  try {
    const snap = await fetchATMOptionSnapshot(symbol, currentPrice);

    if (snap && snap.impliedVolatility > 0.01 && snap.underlyingPrice > 0) {
      const T = Math.max(
        0.001,
        (new Date(snap.expiry + "T12:00:00Z").getTime() - Date.now()) / (365.25 * 86400000)
      );

      // Black-Scholes fair value at current stock price using real Polygon IV
      const bsNow = blackScholesCall(snap.underlyingPrice, snap.strike, T, 0.045, snap.impliedVolatility);
      // Black-Scholes fair value if stock reaches TP
      const bsAtTP = blackScholesCall(takeProfit, snap.strike, T, 0.045, snap.impliedVolatility);

      if (!bsNow || bsNow.price <= 0.01) throw new Error("B-S price at current stock is invalid");

      const estCurrentPrice = bsNow.price;
      const estAtTP = bsAtTP?.price ?? 0;

      const estimatedGainPct =
        estCurrentPrice > 0
          ? parseFloat(((estAtTP - estCurrentPrice) / estCurrentPrice * 100).toFixed(1))
          : null;

      const contractLabel = `${symbol} ${strikeLabel(snap.strike)} CALL (${expiryLabel(snap.expiry)})`;

      logger.info(
        {
          symbol,
          snap: { iv: snap.impliedVolatility, underlying: snap.underlyingPrice, strike: snap.strike },
          estCurrentPrice, estAtTP, T,
        },
        "Option priced via Polygon IV + Black-Scholes"
      );

      return {
        contract: contractLabel,
        strike: snap.strike,
        expiry: snap.expiry,
        optionType: "call",
        estimatedGainPct,
        estimatedCurrentPrice: parseFloat(estCurrentPrice.toFixed(2)),
        dataSource: "polygon",
      };
    }
  } catch (err) {
    logger.warn({ err, symbol }, "Polygon options snapshot unavailable, falling back to Black-Scholes");
  }

  // ── Fallback: Black-Scholes ──────────────────────────────────────────────
  try {
    const K = calcATMStrike(currentPrice);
    const expiry = findMonthlyExpiry(28);
    const T = (expiry.getTime() - Date.now()) / (365.25 * 86400000);
    const sigma = VOL_MAP[symbol] ?? 0.35;

    const bs = blackScholesCall(currentPrice, K, T, 0.045, sigma);
    if (!bs || bs.price <= 0) return null;

    const HOLD_DAYS = 2;
    const deltaGain = bs.delta * (takeProfit - currentPrice);
    const thetaDrag = Math.abs(bs.thetaPerDay) * HOLD_DAYS;
    const netGain = deltaGain - thetaDrag;
    const estimatedGainPct = parseFloat(((netGain / bs.price) * 100).toFixed(1));

    const expiryISO = expiry.toISOString().split("T")[0];

    return {
      contract: `${symbol} ${strikeLabel(K)} CALL (${expiryLabel(expiryISO)})`,
      strike: K,
      expiry: expiryISO,
      optionType: "call",
      estimatedGainPct,
      estimatedCurrentPrice: parseFloat(bs.price.toFixed(2)),
      dataSource: "black-scholes",
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Option recommendation failed");
    return null;
  }
}
