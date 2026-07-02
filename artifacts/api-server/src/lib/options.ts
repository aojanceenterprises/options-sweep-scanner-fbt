import { logger } from "./logger";
import {
  fetchATMOptionSnapshot,
  buildOptionContractTicker,
  fetchOptionContractNow,
  fetchOptionContractPriceOn,
  findNearestListedStrike,
} from "./polygon";
import { fetchYahooOptionNow } from "./yahoo";

// Yahoo only has the CURRENT option chain, so it can fall back for the price of a
// LIVE/recent moment (active "now", or a brand-new entry firing now) but NEVER for a
// historical entry/exit. A Yahoo ENTRY is only valid the instant a signal fires
// (now ≈ entry); this tight window bounds that, AND callers must opt in explicitly
// (only the fire-time scanner does) so a later lazy lock can't persist a stale "now".
const YAHOO_FRESH_ENTRY_MS = 90 * 60 * 1000;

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
  dataSource: "polygon" | "yahoo" | "unavailable";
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
  // ONLY warn "wide"/"extreme" when we have REAL bid/ask that actually proves it. The old
  // logic over-flagged fine contracts (Ben: "sometimes they weren't even that bad"), mostly
  // because the no-quote fallback defaulted to "wide" whenever OI/volume data was thin — and
  // Polygon Starter rarely sends live bid/ask, so that fired constantly on tradable contracts.
  if (bid > 0 && ask > 0 && mid > 0) {
    const pct = ((ask - bid) / mid) * 100;
    if (pct < 12) return "tight";
    if (pct < 30) return "normal";
    if (pct < 50) return "wide";
    return "extreme";
  }
  // No real bid/ask: we CANNOT confirm a wide spread, so never warn one here. Use OI/volume
  // only to REWARD clear liquidity; otherwise stay neutral ("normal"), never "wide"/"extreme".
  if ((oi ?? 0) >= 500 && (vol ?? 0) >= 50) return "tight";
  return "normal";
}

// ---------------------------------------------------------------------------
// Per-ticker implied-volatility fallbacks. Used ONLY as a last-resort IV value
// for display/metadata when Polygon has no live IV. NEVER used to price options —
// all option PRICES are real Polygon trades (Black-Scholes has been removed).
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
 * If Polygon returns no usable snapshot, this returns null (no fallback model).
 * This helper only enriches IV/liquidity metadata — option PRICES are always real
 * Polygon trades fetched elsewhere. Black-Scholes has been removed.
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
  takeProfit: number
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
      // Approach (REAL prices only):
      //   1. Live bid/ask (snap.bid/ask > 0) → use mid directly (most accurate).
      //   2. Neither → use snap.midPrice (day.close / vwap), still a REAL trade.
      // We NEVER model a price with Black-Scholes.

      // 9:30–9:44 ET: Polygon hasn't refreshed yet — show "pending" instead of
      // a stale price built on yesterday's data. User can check back at 9:45+.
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
      const estGamma: number = snap.gamma;

      if (snap.bid > 0 && snap.ask > 0) {
        // Best case: live bid/ask from Polygon
        estCurrentPrice = snap.midPrice;
      } else {
        // No live bid/ask → use Polygon's last traded price (day.close). This is a
        // REAL traded price (may be stale), NEVER a Black-Scholes guess.
        estCurrentPrice = Math.max(0.01, snap.midPrice);
        estDelta = snap.delta;
      }

      // Project to TP from actual current price (not stale underlyingPrice). Uses a
      // 2nd-order (delta + gamma) Taylor expansion instead of a pure linear delta-only
      // move — delta alone assumes it stays constant over the whole remaining distance,
      // which understates the real payoff since delta itself rises as the stock
      // approaches/passes the strike (that rise IS gamma). Both delta and gamma are REAL
      // greeks from Polygon's live snapshot for this exact contract — not a modeled/
      // guessed number — so this stays consistent with "never fabricate a price."
      const move = takeProfit - currentPrice;
      const estAtTP = Math.max(0, estCurrentPrice + estDelta * move + 0.5 * estGamma * move * move);

      const estimatedGainPct =
        estCurrentPrice > 0
          ? parseFloat(((estAtTP - estCurrentPrice) / estCurrentPrice * 100).toFixed(1))
          : null;

      // Entry cost basis is locked separately from the REAL Polygon entry bar
      // (lockRealOptionMeta). This enrichment path NEVER guesses an entry price.
      const optionEntryPrice: number | null = null;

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
          optionEntryPrice,
          tp: takeProfit,
          estCurrentPrice,
          estAtTP,
        },
        "Option enriched via Polygon snapshot (real prices + delta projection)"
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
    logger.warn({ err, symbol }, "Polygon options snapshot unavailable");
  }

  // No real Polygon snapshot → return null. This helper only enriches IV/liquidity
  // metadata; entry/now PRICES come from real Polygon bars elsewhere. We NEVER fall
  // back to a Black-Scholes guess.
  return null;
}

// ---------------------------------------------------------------------------
// Single source of truth: render the STORED standard contract.
//
// The contract (strike/expiry/iv), the REAL entry cost, and (for closed rows) the
// REAL exit price are LOCKED at signal fire/close time (persisted on the signal
// row). buildLockedOptionView renders them PURELY from those stored values — it
// makes NO Polygon call and NEVER computes Black-Scholes, so it is safe to run
// per-row on list endpoints. Both the signal card and the ticker-detail panel
// render the object it returns, guaranteeing identical strike/expiry/entry/exit
// across every view, with no drift. When no real price was ever locked, prices
// render as null (dataSource "unavailable") — never a guess.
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

// A row counts as "locked" only when it has strike, expiry, AND a real locked
// entry price. A partial row (strike/expiry but null entry) means Polygon had no
// real entry trade — it is rendered as "unavailable", never back-filled with a guess.
export function hasStoredOption(meta: StoredOptionMeta): boolean {
  return meta.optionStrike != null && !!meta.optionExpiry && meta.optionEntryPrice != null;
}

// Deterministically derive the standard contract IDENTITY (strike + expiry + iv)
// from a signal's ENTRY (price + time). Anchoring strike to entryPrice and expiry
// to entryTime guarantees the SAME contract no matter when it is first rendered —
// never the request-time ATM/expiry. Pure: no Polygon, no Date.now().
//
// This NEVER prices the option. The cost basis comes from a REAL Polygon entry bar
// (lockRealOptionMeta), which overrides optionEntryPrice/dataSource on a hit. When
// no real price is supplied here, the entry stays null and the source is
// "unavailable" — Black-Scholes has been removed entirely.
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
  const optionEntryPrice = storedEntryPrice ?? null;

  return {
    symbol,
    optionStrike: strike,
    optionExpiry: expiry,
    optionIv: iv,
    optionEntryPrice,
    optionContract: `${symbol} ${strikeLabel(strike)} CALL (${expiryLabel(expiry)})`,
    optionDataSource: optionEntryPrice != null ? "polygon" : "unavailable",
    optionOpenInterest: null,
    optionDayVolume: null,
    optionSpreadQuality: "unavailable",
  };
}

// Render a fully-locked contract PURELY from stored real prices — no Polygon call,
// no Black-Scholes. Used for ALL closed rows (live + backtest): the entry is the
// real locked Polygon entry bar, the "now"/exit is the real locked exit bar. When
// neither is real, prices are null and dataSource is "unavailable".
export function buildLockedOptionView(
  meta: StoredOptionMeta & { optionExitPrice?: number | null }
): OptionSignal | null {
  if (meta.optionStrike == null || !meta.optionExpiry) return null;

  const contract =
    meta.optionContract ??
    `${meta.symbol} ${strikeLabel(meta.optionStrike)} CALL (${expiryLabel(meta.optionExpiry)})`;

  // Entry counts only when it is a REAL price (Polygon, or a Yahoo fallback that was
  // locked at the live moment the signal fired).
  const entryIsReal = meta.optionDataSource === "polygon" || meta.optionDataSource === "yahoo";
  const entry =
    entryIsReal && meta.optionEntryPrice != null && meta.optionEntryPrice > 0
      ? meta.optionEntryPrice
      : null;
  const exit = meta.optionExitPrice != null && meta.optionExitPrice > 0 ? meta.optionExitPrice : null;

  // Realized return from real entry → real exit (both locked). No projection/model.
  let estimatedGainPct: number | null = null;
  if (entry != null && exit != null) {
    estimatedGainPct = parseFloat((((exit - entry) / entry) * 100).toFixed(1));
  }

  const hasRealPrice = entry != null || exit != null;

  return {
    contract,
    strike: meta.optionStrike,
    expiry: meta.optionExpiry,
    optionType: "call",
    estimatedGainPct,
    estimatedCurrentPrice: exit,
    optionEntryPrice: entry,
    iv: meta.optionIv ?? null,
    dataSource: hasRealPrice
      ? meta.optionDataSource === "yahoo"
        ? "yahoo"
        : "polygon"
      : "unavailable",
    bid: null,
    ask: null,
    spreadPct: null,
    spreadQuality: (meta.optionSpreadQuality as SpreadQuality | null) ?? "unavailable",
    openInterest: meta.optionOpenInterest ?? null,
    dayVolume: meta.optionDayVolume ?? null,
  };
}

// ---------------------------------------------------------------------------
// REAL Polygon pricing (the ONLY option price source)
//
// The contract is deterministic (strike from entryPrice, expiry from entryTime),
// so we can fetch the EXACT contract's real traded price from Polygon:
//   - entry → real 30-min bar at the entry moment (historical, immutable)
//   - exit  → real 30-min bar at the exit moment (historical, immutable)
//   - now   → real single-contract snapshot day.close (active trades)
// When Polygon has no trade for the contract, the price is "unavailable" (null) —
// Black-Scholes has been removed; we NEVER lock or display a guessed price.
// ---------------------------------------------------------------------------

/**
 * Lock the standard contract for a signal using its ENTRY (price + time) and fetch
 * the REAL option price at the entry moment from Polygon. Contract selection is
 * identical to deriveStandardOptionMeta (entry-anchored, no drift). If Polygon has
 * no trade for the contract that day, the entry stays null and dataSource is
 * "unavailable" — NEVER a Black-Scholes guess.
 */
export async function lockRealOptionMeta(
  symbol: string,
  entryPrice: number,
  entryTime: Date,
  storedIv?: number | null,
  // Yahoo may stand in for the ENTRY price ONLY at the literal fire moment (now ≈
  // entry). Callers that lock lazily/after-the-fact (e.g. ticker-detail view of an
  // older active trade) must leave this false so Yahoo's CURRENT price is never
  // persisted as a stale, wrong cost basis.
  allowYahooEntry = false
): Promise<StoredOptionMeta | null> {
  const base = deriveStandardOptionMeta(symbol, entryPrice, entryTime, null, storedIv);
  if (!base || base.optionStrike == null || !base.optionExpiry) return base;

  // The naive $-increment rounding in calcATMStrike can land on a strike that isn't
  // actually listed (real ladders for high-priced names like CAT aren't uniform $10
  // steps), which would 404 "contract not found" on every single attempt forever —
  // not a transient failure. Snap to the nearest REAL listed strike before pricing.
  const realStrike = await findNearestListedStrike(symbol, base.optionExpiry, "call", base.optionStrike);
  if (realStrike != null && realStrike !== base.optionStrike) {
    base.optionStrike = realStrike;
  }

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

  // Polygon had no real trade for this contract. If this entry is happening RIGHT NOW
  // (a brand-new/live signal — caller opts in AND the fire moment is fresh), the current
  // Yahoo chain price ≈ the entry price, so it's a legit REAL fallback. Otherwise (older
  // entry, or a lazy lock) Yahoo's CURRENT price would be wrong, so we skip it and stay
  // unavailable. NEVER a Black-Scholes guess either way.
  const isFreshEntry =
    allowYahooEntry && Date.now() - entryTime.getTime() <= YAHOO_FRESH_ENTRY_MS;
  if (isFreshEntry) {
    const yahooEntry = await fetchYahooOptionNow(symbol, base.optionExpiry, base.optionStrike, "call");
    if (yahooEntry != null && yahooEntry > 0) {
      return {
        ...base,
        optionEntryPrice: yahooEntry,
        optionContract: label,
        optionDataSource: "yahoo",
      };
    }
  }

  // Neither Polygon nor Yahoo had a real price → unavailable (UI shows "price not
  // available"), never a made-up number.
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
  const entryIsReal = meta.optionDataSource === "polygon" || meta.optionDataSource === "yahoo";
  const realEntry =
    entryIsReal && meta.optionEntryPrice != null && meta.optionEntryPrice > 0
      ? meta.optionEntryPrice
      : null;

  const ticker = buildOptionContractTicker(meta.symbol, meta.optionExpiry, "call", meta.optionStrike);

  let realNow: number | null = null;
  let realDelta: number | null = null;
  let realUnderlying: number | null = null;
  let nowSource: "polygon" | "yahoo" | null = null;

  if (ticker) {
    if (isActive) {
      const snap = await fetchOptionContractNow(meta.symbol, ticker);
      if (snap && snap.price > 0) {
        realNow = snap.price;
        realDelta = snap.delta;
        realUnderlying = snap.underlyingPrice;
        nowSource = "polygon";
      } else {
        // Polygon snapshot missing → Yahoo's CURRENT chain is a legit real fallback for
        // an ACTIVE trade's live price (greeks/underlying stay null, projection skipped).
        const yahooNow = await fetchYahooOptionNow(
          meta.symbol,
          meta.optionExpiry,
          meta.optionStrike,
          "call"
        );
        if (yahooNow != null && yahooNow > 0) {
          realNow = yahooNow;
          nowSource = "yahoo";
        }
      }
    } else if (exitOptionPrice != null && exitOptionPrice > 0) {
      realNow = exitOptionPrice;
      nowSource = "polygon";
    } else {
      realNow = await fetchOptionContractPriceOn(ticker, asOf);
      if (realNow != null && realNow > 0) nowSource = "polygon";
    }
  }
  if (realNow != null && realNow <= 0) {
    realNow = null;
    nowSource = null;
  }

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

  // Source priority: Polygon if either side came from Polygon, else Yahoo if any side
  // is a Yahoo live fallback, else unavailable. Black-Scholes is NEVER produced here.
  const entrySource = realEntry != null ? (meta.optionDataSource === "yahoo" ? "yahoo" : "polygon") : null;
  const liveDataSource: "polygon" | "yahoo" | "unavailable" = !hasRealPrice
    ? "unavailable"
    : entrySource === "polygon" || nowSource === "polygon"
      ? "polygon"
      : "yahoo";

  return {
    contract,
    strike: meta.optionStrike,
    expiry: meta.optionExpiry,
    optionType: "call",
    estimatedGainPct,
    estimatedCurrentPrice: realNow != null ? parseFloat(realNow.toFixed(2)) : null,
    optionEntryPrice: realEntry,
    iv: meta.optionIv ?? null,
    dataSource: liveDataSource,
    bid: null,
    ask: null,
    spreadPct: null,
    spreadQuality: (meta.optionSpreadQuality as SpreadQuality | null) ?? "unavailable",
    openInterest: meta.optionOpenInterest ?? null,
    dayVolume: meta.optionDayVolume ?? null,
  };
}
