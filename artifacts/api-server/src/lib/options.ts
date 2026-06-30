import { logger } from "./logger";
import {
  fetchATMOptionSnapshot,
  buildOptionContractTicker,
  fetchOptionContractNow,
  fetchOptionContractPriceOn,
} from "./polygon";

export type SpreadQuality = "tight" | "normal" | "wide" | "extreme" | "unavailable";

export interface OptionSignal {
  contract: string;
  strike: number;
  expiry: string;
  optionType: "call" | "put";
  estimatedGainPct: number | null;
  estimatedCurrentPrice: number | null;
  optionEntryPrice: number | null;
  iv: number | null;
  dataSource: "polygon" | "black-scholes" | "unavailable";
  // Spread data
  bid: number | null;
  ask: number | null;
  spreadPct: number | null;          // (ask - bid) / mid × 100 when bid/ask available
  spreadQuality: SpreadQuality;      // classification for UI
  // Liquidity context (from day data — always available)
  openInterest: number | null;
  dayVolume: number | null;
  // True when signal fired in the 9:30–9:44 ET window with no Polygon IV yet
  dataPending?: boolean;
}

function classifySpread(bid: number, ask: number, mid: number, oi?: number, vol?: number): SpreadQuality {
  // If we have bid/ask use them directly
  if (bid > 0 && ask > 0) {
    const pct = ((ask - bid) / mid) * 100;
    if (pct < 8) return "tight";
    if (pct < 20) return "normal";
    if (pct < 35) return "wide";
    return "extreme";
  }
  // Fallback: estimate liquidity from OI + day volume.
  // Without actual bid/ask we can never confirm "extreme" — cap at "wide".
  const oiScore  = (oi  ?? 0) >= 500  ? 2 : (oi  ?? 0) >= 100 ? 1 : 0;
  const volScore = (vol ?? 0) >= 50   ? 2 : (vol ?? 0) >= 10  ? 1 : 0;
  const score = oiScore + volScore;
  if (score >= 4) return "tight";
  if (score >= 3) return "normal";
  return "wide"; // don't escalate to "extreme" without confirmed bid/ask data
}

// ---------------------------------------------------------------------------
// Black-Scholes fallback — calibrated per-ticker volatility assumptions
// ---------------------------------------------------------------------------

export const VOL_MAP: Record<string, number> = {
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

export function blackScholesCall(S: number, K: number, T: number, r: number, sigma: number) {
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

export function calcATMStrike(price: number): number {
  if (price < 10) return Math.round(price * 2) / 2;
  if (price < 50) return Math.round(price);
  if (price < 100) return Math.round(price / 2.5) * 2.5;
  if (price < 200) return Math.round(price / 5) * 5;
  if (price < 500) return Math.round(price / 5) * 5;
  return Math.round(price / 10) * 10;
}

export function findMonthlyExpiry(minDTE = 28, from?: Date): Date {
  const now = from ?? new Date();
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

export function strikeLabel(strike: number): string {
  if (strike >= 1000) return `$${(strike / 1000).toFixed(1)}k`;
  return `$${strike % 1 === 0 ? strike : strike.toFixed(2)}`;
}

export function expiryLabel(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Builds an option recommendation with a real price and projected gain at TP.
 *
 * Primary model (Polygon Options Starter):
 *   Uses the actual last-traded price from Polygon's options chain (day.close)
 *   as the current option price, then delta-projects what that option would be
 *   worth if the stock reaches the take-profit level:
 *
 *     current = day.close          ← real last traded price from Polygon
 *     at_TP   = day.close + delta × (TP − snap.underlyingPrice)
 *     gain%   = (at_TP − current) / current × 100
 *
 *   snap.underlyingPrice = real-time stock price from Polygon's options feed.
 *   snap.delta           = real-time Greek from Polygon.
 *
 *   NOTE: Polygon Starter plan does NOT provide live bid/ask (last_quote is
 *   always null). day.close is the last intraday trade price — accurate and
 *   real, just not a live quote.
 *
 * Fallback model (Black-Scholes with calibrated vol):
 *   Used only when Polygon returns no day.close (e.g. no intraday trades yet).
 */
/** True when current wall-clock ET time is in the 9:30–9:44 window.
 *  Polygon Starter only carries the prior session's option snapshot until
 *  the first 15-min delayed bar closes (~9:45 ET), so prices in this window
 *  are unreliable. Show a "pending" state to the user instead.
 */
function isPreOptionDataWindow(): boolean {
  const now = new Date();
  const month = now.getUTCMonth() + 1; // 1-12
  const isDST = month >= 3 && month <= 11; // rough (March–November)
  const etOffsetMin = isDST ? 240 : 300;  // minutes behind UTC
  const utcMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const etMin = ((utcMin - etOffsetMin) % 1440 + 1440) % 1440;
  return etMin >= 570 && etMin < 585; // [9:30, 9:45)
}

export async function buildOptionRecommendation(
  symbol: string,
  currentPrice: number,
  takeProfit: number,
  stockEntryPrice?: number   // if provided, delta-backfill the entry option price
): Promise<OptionSignal | null> {
  if (!currentPrice || currentPrice <= 0) return null;

  // ── Primary: Polygon day.close + real-time delta projection ──────────────
  try {
    const snap = await fetchATMOptionSnapshot(symbol, currentPrice);

    if (snap && snap.midPrice > 0.01 && snap.underlyingPrice > 0 && snap.delta > 0) {
      // --- Pricing strategy ---
      // Polygon Starter only provides day.close (last intraday trade), which can be hours
      // stale (or from a prior session if no trades yet today). Using it directly causes the
      // "NOW" price to appear frozen even as the stock moves significantly.
      //
      // Better approach:
      //   1. Live bid/ask (snap.bid/ask > 0) → use mid directly (most accurate).
      //   2. No live quote but Polygon IV available → Black-Scholes with actual current
      //      stock price + Polygon's IV. Much more accurate than stale day.close when
      //      the underlying has moved since the option last traded.
      //   3. Neither → fall back to snap.midPrice (day.close / vwap).

      // 9:30–9:44 ET: Polygon hasn't refreshed yet — show "pending" instead of
      // a BS estimate built on yesterday's IV. User can check back at 9:45+.
      if (isPreOptionDataWindow() && snap.impliedVolatility <= 0) {
        logger.info({ symbol, strike: snap.strike, expiry: snap.expiry }, "option data pending — pre-market window");
        return {
          contract: `${symbol} ${strikeLabel(snap.strike)} CALL (${expiryLabel(snap.expiry)})`,
          strike: snap.strike,
          expiry: snap.expiry,
          optionType: "call",
          estimatedGainPct: null,
          estimatedCurrentPrice: null,
          optionEntryPrice: null,
          iv: null,
          dataSource: "polygon",
          bid: null, ask: null, spreadPct: null,
          spreadQuality: "unavailable",
          openInterest: snap.openInterest ?? null,
          dayVolume: snap.dayVolume ?? null,
          dataPending: true,
        };
      }

      const expDate = new Date(snap.expiry + 'T00:00:00Z');
      const T = Math.max(0.001, (expDate.getTime() - Date.now()) / (365.25 * 86400000));
      // IV source priority:
      //   1. Polygon's live IV (best — reflects current market conditions)
      //   2. Calibrated vol map (pre-tuned per-ticker — safe fallback for 9:30 AM
      //      or any time Polygon hasn't refreshed IV for this contract yet)
      // Never fall through to stale day.close when we can BS with a known sigma.
      const polygonIV = snap.impliedVolatility > 0 && snap.impliedVolatility < 5
        ? snap.impliedVolatility
        : null;
      const iv = polygonIV ?? VOL_MAP[symbol] ?? 0.35;

      let estCurrentPrice: number;
      let estDelta: number = snap.delta;

      if (snap.bid > 0 && snap.ask > 0) {
        // Best case: live bid/ask from Polygon
        estCurrentPrice = snap.midPrice;
      } else {
        // BS with current stock price + best available IV.
        // Works at 9:30 AM (no intraday option trades yet) because we use the
        // actual current stock price from our bar data, not Polygon's stale underlying.
        const bsNow = blackScholesCall(currentPrice, snap.strike, T, 0.045, iv);
        estCurrentPrice = bsNow && bsNow.price > 0.01 ? bsNow.price : Math.max(0.01, snap.midPrice);
        estDelta = bsNow?.delta ?? snap.delta;
      }

      // Project to TP from actual current price (not stale underlyingPrice)
      const estAtTP = Math.max(0, estCurrentPrice + estDelta * (takeProfit - currentPrice));

      const estimatedGainPct =
        estCurrentPrice > 0
          ? parseFloat(((estAtTP - estCurrentPrice) / estCurrentPrice * 100).toFixed(1))
          : null;

      // Entry price: BS with entry stock price + same IV.
      // At 9:30 AM this uses the exact signal entry price + calibrated (or Polygon) IV —
      // the best possible estimate of what the option was worth when the trade triggered.
      const optionEntryPrice = (() => {
        if (stockEntryPrice == null || stockEntryPrice <= 0) return null;
        const bsEntry = blackScholesCall(stockEntryPrice, snap.strike, T, 0.045, iv);
        if (bsEntry && bsEntry.price > 0.01) return parseFloat(bsEntry.price.toFixed(2));
        return parseFloat(
          Math.max(0.01, estCurrentPrice + estDelta * (stockEntryPrice - currentPrice)).toFixed(2)
        );
      })();

      const contractLabel = `${symbol} ${strikeLabel(snap.strike)} CALL (${expiryLabel(snap.expiry)})`;

      logger.info(
        {
          symbol,
          hasBidAsk: snap.bid > 0 && snap.ask > 0,
          iv,
          dayClose: snap.midPrice,
          underlyingNow: snap.underlyingPrice,
          currentPrice,
          delta: estDelta,
          stockEntryPrice,
          optionEntryPrice,
          tp: takeProfit,
          estCurrentPrice,
          estAtTP,
        },
        "Option priced via BS+IV (current price) + delta projection"
      );

      const hasBidAsk = snap.bid > 0 && snap.ask > 0;
      const spreadPct = hasBidAsk
        ? parseFloat((((snap.ask - snap.bid) / estCurrentPrice) * 100).toFixed(1))
        : null;

      return {
        contract: contractLabel,
        strike: snap.strike,
        expiry: snap.expiry,
        optionType: "call",
        estimatedGainPct,
        estimatedCurrentPrice: parseFloat(estCurrentPrice.toFixed(2)),
        optionEntryPrice,
        iv,
        dataSource: "polygon",
        bid: hasBidAsk ? parseFloat(snap.bid.toFixed(2)) : null,
        ask: hasBidAsk ? parseFloat(snap.ask.toFixed(2)) : null,
        spreadPct,
        spreadQuality: classifySpread(snap.bid, snap.ask, estCurrentPrice, snap.openInterest, snap.dayVolume),
        openInterest: snap.openInterest,
        dayVolume: snap.dayVolume,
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
      optionEntryPrice: null,
      iv: sigma,
      dataSource: "black-scholes",
      bid: null,
      ask: null,
      spreadPct: null,
      spreadQuality: "unavailable" as SpreadQuality,
      openInterest: null,
      dayVolume: null,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Option recommendation failed");
    return null;
  }
}

// ---------------------------------------------------------------------------
// Single source of truth: render the STORED standard contract.
//
// The contract (strike/expiry/iv) and entry cost are LOCKED at signal fire time
// (persisted on the signal row). This pure function only recomputes the "now"
// price via Black-Scholes from the live/exit stock price + the stored IV — it
// makes NO Polygon call, so it is safe to run per-row on list endpoints.
// Both the signal card and the ticker-detail panel render the object it returns,
// guaranteeing identical strike/expiry/entry/now across every view, with no
// day-to-day drift (the entry is never recomputed).
// ---------------------------------------------------------------------------

export interface StoredOptionMeta {
  symbol: string;
  optionStrike: number | null;
  optionExpiry: string | null; // YYYY-MM-DD
  optionIv: number | null;
  optionEntryPrice: number | null;
  optionContract?: string | null;
  optionDataSource?: string | null;
  optionOpenInterest?: number | null;
  optionDayVolume?: number | null;
  optionSpreadQuality?: string | null;
}

// A row counts as "locked" only when it has the three fields buildStandardOptionView
// needs to render a complete contract without falling back: strike, expiry, AND the
// locked entry price. A partial row (strike/expiry but null entry) must fall through
// to deriveStandardOptionMeta so the entry gets computed + persisted, never rendered null.
export function hasStoredOption(meta: StoredOptionMeta): boolean {
  return meta.optionStrike != null && !!meta.optionExpiry && meta.optionEntryPrice != null;
}

// Deterministically derive the standard contract from a signal's ENTRY (price +
// time). Used to lock the contract for rows that never got fire-time metadata
// (legacy backfill + the detail-route lazy path). Anchoring strike to entryPrice
// and expiry to entryTime guarantees the SAME contract no matter when it is first
// rendered — never the request-time ATM/expiry. Pure: no Polygon, no Date.now().
export function deriveStandardOptionMeta(
  symbol: string,
  entryPrice: number,
  entryTime: Date,
  storedEntryPrice?: number | null,
  storedIv?: number | null
): StoredOptionMeta | null {
  if (!entryPrice || entryPrice <= 0) return null;
  const strike = calcATMStrike(entryPrice);
  if (strike <= 0) return null;

  const expiryDate = findMonthlyExpiry(28, entryTime);
  const expiry = expiryDate.toISOString().slice(0, 10); // YYYY-MM-DD
  const iv = storedIv ?? VOL_MAP[symbol] ?? 0.35;

  let optionEntryPrice = storedEntryPrice ?? null;
  if (optionEntryPrice == null) {
    const T = Math.max(
      0.0001,
      (expiryDate.getTime() - entryTime.getTime()) / (365.25 * 86400000)
    );
    const bs = blackScholesCall(entryPrice, strike, T, 0.045, iv);
    optionEntryPrice = bs && bs.price > 0 ? parseFloat(bs.price.toFixed(2)) : null;
  }
  if (optionEntryPrice == null) return null;

  return {
    symbol,
    optionStrike: strike,
    optionExpiry: expiry,
    optionIv: iv,
    optionEntryPrice,
    optionContract: `${symbol} ${strikeLabel(strike)} CALL (${expiryLabel(expiry)})`,
    optionDataSource: "black-scholes",
    optionOpenInterest: null,
    optionDayVolume: null,
    optionSpreadQuality: "unavailable",
  };
}

export function buildStandardOptionView(
  meta: StoredOptionMeta,
  priceForNow: number | null,
  takeProfit: number,
  asOf: Date = new Date()
): OptionSignal | null {
  const strike = meta.optionStrike;
  const expiry = meta.optionExpiry;
  if (strike == null || !expiry) return null;

  const iv = meta.optionIv ?? VOL_MAP[meta.symbol] ?? 0.35;
  const expDate = new Date(expiry + "T00:00:00Z");
  // T is measured to the LOCKED expiry from `asOf` (now for active trades, the
  // exit time for closed trades) so theta decay is reflected honestly.
  const T = Math.max(0.0001, (expDate.getTime() - asOf.getTime()) / (365.25 * 86400000));
  const entry = meta.optionEntryPrice ?? null;

  let estCurrent: number | null = null;
  let estimatedGainPct: number | null = null;
  if (priceForNow != null && priceForNow > 0) {
    const bsNow = blackScholesCall(priceForNow, strike, T, 0.045, iv);
    if (bsNow && bsNow.price > 0) {
      estCurrent = parseFloat(bsNow.price.toFixed(2));
      const bsTp = blackScholesCall(takeProfit, strike, T, 0.045, iv);
      if (bsTp && bsTp.price > 0 && estCurrent > 0) {
        estimatedGainPct = parseFloat((((bsTp.price - estCurrent) / estCurrent) * 100).toFixed(1));
      }
    }
  }

  const dataSource: "polygon" | "black-scholes" =
    meta.optionDataSource === "polygon" ? "polygon" : "black-scholes";
  const spreadQuality = (meta.optionSpreadQuality as SpreadQuality | null) ?? "unavailable";

  return {
    contract:
      meta.optionContract ??
      `${meta.symbol} ${strikeLabel(strike)} CALL (${expiryLabel(expiry)})`,
    strike,
    expiry,
    optionType: "call",
    estimatedGainPct,
    estimatedCurrentPrice: estCurrent,
    optionEntryPrice: entry,
    iv,
    dataSource,
    bid: null,
    ask: null,
    spreadPct: null,
    spreadQuality,
    openInterest: meta.optionOpenInterest ?? null,
    dayVolume: meta.optionDayVolume ?? null,
  };
}

// ---------------------------------------------------------------------------
// REAL Polygon pricing (preferred over Black-Scholes)
//
// The contract is deterministic (strike from entryPrice, expiry from entryTime),
// so we can fetch the EXACT contract's real traded price from Polygon:
//   - entry → real 30-min bar at the entry moment (historical, immutable)
//   - exit  → real 30-min bar at the exit moment (historical, immutable)
//   - now   → real single-contract snapshot day.close (active trades)
// Black-Scholes remains the fallback when Polygon has no trade for the contract.
// ---------------------------------------------------------------------------

/**
 * Lock the standard contract for a signal using its ENTRY (price + time) and fetch
 * the REAL option price at the entry moment from Polygon. Contract selection is
 * identical to deriveStandardOptionMeta (entry-anchored, no drift); only the entry
 * price is real instead of Black-Scholes. Falls back to BS entry if Polygon has no
 * trade for the contract that day.
 */
export async function lockRealOptionMeta(
  symbol: string,
  entryPrice: number,
  entryTime: Date,
  storedIv?: number | null
): Promise<StoredOptionMeta | null> {
  const base = deriveStandardOptionMeta(symbol, entryPrice, entryTime, null, storedIv);
  if (!base || base.optionStrike == null || !base.optionExpiry) return base;

  const ticker = buildOptionContractTicker(symbol, base.optionExpiry, "call", base.optionStrike);
  const realEntry = await fetchOptionContractPriceOn(ticker, entryTime);
  const label = `${symbol} ${strikeLabel(base.optionStrike)} CALL (${expiryLabel(base.optionExpiry)})`;
  if (realEntry != null && realEntry > 0) {
    return {
      ...base,
      optionEntryPrice: realEntry,
      optionContract: ticker ? label : base.optionContract,
      optionDataSource: "polygon",
    };
  }
  // No real Polygon trade for this contract → NEVER lock a Black-Scholes guess.
  // Keep the deterministic contract identity (strike/expiry) but mark the price
  // unavailable so the UI shows "price not available" instead of a made-up number.
  return {
    ...base,
    optionEntryPrice: null,
    optionContract: label,
    optionDataSource: "unavailable",
  };
}

/**
 * Fetch the REAL option price at a closed signal's exit moment. Historical and
 * immutable, so safe to lock once into optionExitPrice.
 */
export async function fetchRealOptionExitPrice(
  meta: StoredOptionMeta,
  exitTime: Date
): Promise<number | null> {
  if (meta.optionStrike == null || !meta.optionExpiry) return null;
  const ticker = buildOptionContractTicker(meta.symbol, meta.optionExpiry, "call", meta.optionStrike);
  return fetchOptionContractPriceOn(ticker, exitTime);
}

/**
 * Render the stored contract using REAL Polygon "now" price instead of Black-Scholes.
 *   - active  → real single-contract snapshot day.close (cached 60s)
 *   - closed  → exitOptionPrice (already locked) or a real historical fetch at asOf
 * Entry is always the stored locked value. AT-TP projection uses the real delta when
 * available. If Polygon has no real price, prices are returned as null with
 * dataSource "unavailable" — Black-Scholes is NEVER used for live signals.
 */
export async function buildStandardOptionViewLive(
  meta: StoredOptionMeta,
  _priceForNow: number | null,
  takeProfit: number,
  asOf: Date,
  isActive: boolean,
  exitOptionPrice?: number | null
): Promise<OptionSignal | null> {
  if (meta.optionStrike == null || !meta.optionExpiry) return null;

  const contract =
    meta.optionContract ??
    `${meta.symbol} ${strikeLabel(meta.optionStrike)} CALL (${expiryLabel(meta.optionExpiry)})`;

  // Entry must be a REAL Polygon price — never a Black-Scholes guess. If the stored
  // entry was not sourced from Polygon, we render it as unavailable rather than fake it.
  const realEntry =
    meta.optionDataSource === "polygon" && meta.optionEntryPrice != null && meta.optionEntryPrice > 0
      ? meta.optionEntryPrice
      : null;

  const ticker = buildOptionContractTicker(meta.symbol, meta.optionExpiry, "call", meta.optionStrike);

  let realNow: number | null = null;
  let realDelta: number | null = null;
  let realUnderlying: number | null = null;

  if (ticker) {
    if (isActive) {
      const snap = await fetchOptionContractNow(meta.symbol, ticker);
      if (snap) {
        realNow = snap.price;
        realDelta = snap.delta;
        realUnderlying = snap.underlyingPrice;
      }
    } else if (exitOptionPrice != null && exitOptionPrice > 0) {
      realNow = exitOptionPrice;
    } else {
      realNow = await fetchOptionContractPriceOn(ticker, asOf);
    }
  }
  if (realNow != null && realNow <= 0) realNow = null;

  // AT-TP projection only from a REAL snapshot delta; otherwise leave it null.
  // We never model a projected gain from a guessed volatility.
  let estimatedGainPct: number | null = null;
  if (
    realNow != null &&
    realDelta != null && realDelta > 0 &&
    realUnderlying != null && realUnderlying > 0
  ) {
    const atTp = Math.max(0, realNow + realDelta * (takeProfit - realUnderlying));
    estimatedGainPct = parseFloat((((atTp - realNow) / realNow) * 100).toFixed(1));
  }

  const hasRealPrice = realEntry != null || realNow != null;

  return {
    contract,
    strike: meta.optionStrike,
    expiry: meta.optionExpiry,
    optionType: "call",
    estimatedGainPct,
    estimatedCurrentPrice: realNow != null ? parseFloat(realNow.toFixed(2)) : null,
    optionEntryPrice: realEntry,
    iv: meta.optionIv ?? null,
    // Real price (entry and/or now) → "polygon"; nothing real → "unavailable".
    // Black-Scholes is NEVER produced here.
    dataSource: hasRealPrice ? "polygon" : "unavailable",
    bid: null,
    ask: null,
    spreadPct: null,
    spreadQuality: (meta.optionSpreadQuality as SpreadQuality | null) ?? "unavailable",
    openInterest: meta.optionOpenInterest ?? null,
    dayVolume: meta.optionDayVolume ?? null,
  };
}
