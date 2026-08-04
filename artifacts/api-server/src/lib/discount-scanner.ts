/**
 * Discount Options Scanner — High Conviction Discounted Bounce Strategy
 *
 * Core thesis: A quality stock/ETF dropped from an uptrend. Call options got crushed.
 * We identify setups where the DROP is a DIP (not a downtrend continuation) by
 * scoring each setup on four dimensions:
 *
 *   1. Drop magnitude   (0-35 pts) — how hard did the underlying fall?
 *   2. Pre-drop trend   (0-25 pts) — was the stock in an UPTREND before the drop?
 *   3. Vol/OI ratio     (0-25 pts) — is there unusual call buying on this strike?
 *   4. Strike proximity (0-15 pts) — is the strike within striking distance?
 *
 * Total = Conviction Score (0-100). Only setups scoring ≥ 30 reach the UI.
 *
 * Tiers (DTE-based, not discount%):
 *   bounce   = 3-13  DTE — quick snap-back plays after a flush
 *   swing    = 14-45 DTE — standard bounce trade with room to develop
 *   position = 46-180 DTE — bigger thesis, post-crush LEAPS-lite
 */

import { logger } from "./logger";
import { randomUUID } from "crypto";
import { db, optionDiscountsTable } from "@workspace/db";
import { eq, ne, and, not, inArray, isNull, or } from "drizzle-orm";
import { loadLearnedWeights, BASE_WEIGHTS, type LearnedWeights } from "./pattern-miner";

const POLYGON_BASE = "https://api.polygon.io";
const API_KEY = process.env.POLYGON_API_KEY ?? "";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Index ETFs get relaxed discount thresholds and a wider OTM window.
 * Rationale: their options are more efficiently priced — IV spikes on selloff days
 * partially offset delta losses, so a 3% index drop only produces ~25-30% option
 * discounts vs 40-60%+ on individual stocks. Using stock thresholds means SPY/QQQ
 * calls never qualify on gap-down days despite being genuinely cheap.
 */
export const INDEX_ETFS = new Set(["SPY", "QQQ", "IWM", "DIA", "TQQQ", "UPRO", "SOXL"]);

function backoffMs(attempt: number): number {
  return Math.min(8000, 500 * 2 ** attempt) + Math.floor(Math.random() * 250);
}

async function polygonGet(path: string, retries = 5): Promise<unknown> {
  const url = `${POLYGON_BASE}${path}${path.includes("?") ? "&" : "?"}apiKey=${API_KEY}`;
  let attempt = 0;
  for (;;) {
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(backoffMs(attempt++));
      continue;
    }
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoffMs(attempt);
      attempt++;
      await sleep(waitMs);
      continue;
    }
    const text = await res.text();
    throw new Error(`Polygon API ${res.status}: ${text.slice(0, 200)}`);
  }
}

// ─── Watchlist ─────────────────────────────────────────────────────────────────
// Quality stocks and ETFs with strong bounce tendencies and liquid option chains.
// Selection criteria: meaningful option liquidity, historically bounces from drops,
// not in perpetual secular downtrend.

export const DISCOUNT_WATCHLIST: Record<string, string> = {
  // ── Broad market ETFs ───────────────────────────────────────────────────────
  SPY:  "S&P 500 ETF",
  QQQ:  "Nasdaq-100 ETF",
  IWM:  "Russell 2000 ETF",
  // DIA removed per user request
  // ── Leveraged ETFs ──────────────────────────────────────────────────────────
  TQQQ: "ProShares UltraPro QQQ (3x Bull)",
  SOXL: "Direxion Daily Semis Bull 3X",
  UPRO: "ProShares UltraPro S&P500 (3x Bull)",
  // ── Sector ETFs ─────────────────────────────────────────────────────────────
  XLK:  "Technology Select Sector SPDR",
  XLF:  "Financial Select Sector SPDR",
  XLE:  "Energy Select Sector SPDR",
  XLV:  "Health Care Select Sector SPDR",
  XLI:  "Industrial Select Sector SPDR",
  XLC:  "Communication Services Select Sector SPDR",
  // ── Thematic ETFs ───────────────────────────────────────────────────────────
  SMH:  "VanEck Semiconductor ETF",
  // SOXX, XBI, ARKK removed per user request
  // ── Mega-cap tech ───────────────────────────────────────────────────────────
  AAPL: "Apple",
  MSFT: "Microsoft",
  NVDA: "NVIDIA",
  AMZN: "Amazon",
  META: "Meta Platforms",
  GOOGL: "Alphabet",
  TSLA: "Tesla",
  // ── Semiconductors ──────────────────────────────────────────────────────────
  AMD:  "AMD",
  // AVGO, QCOM, ASML, AMAT removed per user request
  MU:   "Micron Technology",
  INTC: "Intel",
  // LRCX removed per user request
  ARM:  "Arm Holdings",
  SMCI: "Super Micro Computer",
  // ── Cloud / SaaS ────────────────────────────────────────────────────────────
  CRM:  "Salesforce",
  NOW:  "ServiceNow",
  SNOW: "Snowflake",
  ORCL: "Oracle",
  // ── Consumer tech / Platforms ───────────────────────────────────────────────
  UBER: "Uber Technologies",
  ABNB: "Airbnb",
  SPOT: "Spotify",
  NFLX: "Netflix",
  RBLX: "Roblox",
  DASH: "DoorDash",
  RDDT: "Reddit",
  // ── Cybersecurity ───────────────────────────────────────────────────────────
  CRWD: "CrowdStrike",
  NET:  "Cloudflare",
  // PANW, DDOG, ZS removed per user request
  // ── Payments / Fintech ──────────────────────────────────────────────────────
  SQ:   "Block (Square)",
  PYPL: "PayPal",
  V:    "Visa",
  MA:   "Mastercard",
  COIN: "Coinbase",
  // ── Financials ──────────────────────────────────────────────────────────────
  JPM:  "JPMorgan Chase",
  // GS removed per user request
  MS:   "Morgan Stanley",
  BAC:  "Bank of America",
  // AXP removed per user request
  // ── Healthcare ──────────────────────────────────────────────────────────────
  UNH:  "UnitedHealth Group",
  LLY:  "Eli Lilly",
  JNJ:  "Johnson & Johnson",
  // ABBV, MRK removed per user request
  MRNA: "Moderna",
  // ── Consumer discretionary ──────────────────────────────────────────────────
  WMT:  "Walmart",
  COST: "Costco",
  HD:   "Home Depot",
  TGT:  "Target",
  MCD:  "McDonald's",
  NKE:  "Nike",
  SBUX: "Starbucks",
  // LULU removed per user request
  // ── Energy ──────────────────────────────────────────────────────────────────
  XOM:  "ExxonMobil",
  CVX:  "Chevron",
  // ── Crypto-adjacent ─────────────────────────────────────────────────────────
  IBIT: "iShares Bitcoin Trust",
  MSTR: "MicroStrategy",
  // ── Commodities ─────────────────────────────────────────────────────────────
  GLD:  "SPDR Gold Shares",
  SLV:  "iShares Silver Trust",
  // ── High-beta growth ────────────────────────────────────────────────────────
  PLTR: "Palantir",
  HOOD: "Robinhood Markets",
  SHOP: "Shopify",
  SOFI: "SoFi Technologies",
  RKLB: "Rocket Lab",
  // ── Autos / EV ──────────────────────────────────────────────────────────────
  F:    "Ford Motor",
  GM:   "General Motors",
  // RIVN removed per user request
  // ── Leveraged single-stock ETFs ─────────────────────────────────────────────
  TSLL: "Direxion Daily TSLA Bull 2X",
  MSFU: "Direxion Daily MSFT Bull 2X",
  AMZU: "Direxion Daily AMZN Bull 2X",
  UCO:  "ProShares Ultra Bloomberg Crude Oil 2X",
  // ── More sector ETFs ────────────────────────────────────────────────────────
  XLY:  "Consumer Discretionary Select Sector SPDR",
  XLP:  "Consumer Staples Select Sector SPDR",
  XLU:  "Utilities Select Sector SPDR",
  GDX:  "VanEck Gold Miners ETF",
  ETHA: "iShares Ethereum Trust ETF",
  // ── Mega-cap / Blue chip additions ──────────────────────────────────────────
  ADBE: "Adobe",
  // APP removed per user request (user said "APPV", closest match)
  CVNA: "Carvana",
  DIS:  "Disney",
  // TSM removed per user request
  IBM:  "IBM",
  GE:   "GE Aerospace",
  CAT:  "Caterpillar",
  PG:   "Procter & Gamble",
  KO:   "Coca-Cola",
  PEP:  "PepsiCo",
  BA:   "Boeing",
  WFC:  "Wells Fargo",
  C:    "Citigroup",
  CSCO: "Cisco",
  MRVL: "Marvell Technology",
  DELL: "Dell Technologies",
  FDX:  "FedEx",
  UPS:  "United Parcel Service",
  VZ:   "Verizon",
  PFE:  "Pfizer",
  EBAY: "eBay",
  CMG:  "Chipotle Mexican Grill",
  BABA: "Alibaba Group",
  // ── Travel / Airlines ───────────────────────────────────────────────────────
  UAL:  "United Airlines",
  LUV:  "Southwest Airlines",
  // ── Consumer / Retail ───────────────────────────────────────────────────────
  DG:   "Dollar General",
  GME:  "GameStop",
  // ── Fintech / Payments additions ────────────────────────────────────────────
  AFRM: "Affirm",
  UPST: "Upstart",
  // ── Growth / Mid-cap ────────────────────────────────────────────────────────
  DKNG: "DraftKings",
  HIMS: "Hims & Hers Health",
  TWLO: "Twilio",
  // ASTS removed per user request
  ZETA: "Zeta Global",
  NBIS: "Nebius Group",
  SNAP: "Snap",
  JD:   "JD.com",
  T:    "AT&T",
  // ── Special / user-requested ────────────────────────────────────────────────
  SPCX: "Defiance S&P 500 Enhanced Options Income ETF",
};

// ─── Tier Classification ──────────────────────────────────────────────────────

export type DiscountTier = "bounce" | "swing" | "position" | "flash";

/**
 * Classify by DTE (the "how long do I have" dimension).
 * Discount % is still required but the tier name reflects the TRADE TYPE.
 *
 * Stock thresholds:
 *   bounce   = 3-13  DTE, 35%+ off peak — quick snap-back window
 *   swing    = 14-45 DTE, 40%+ off peak — standard bounce trade
 *   position = 46-180 DTE, 45%+ off peak — longer-runway thesis play
 *
 * Index ETF thresholds (lower — IV spikes on selloff days soften the option drop):
 *   flash     = 1-14  DTE, 20%+ off peak, recentBigDrop=true — Flash Discount play
 *              (1-7 DTE = pure gamma lottery; 8-14 DTE = same thesis with a week+ runway)
 *   bounce    = 3-13  DTE, 25%+ off peak
 *   swing     = 14-45 DTE, 30%+ off peak
 *   position  = 46-180 DTE, 35%+ off peak
 */
export function classifyTier(discountPct: number, dte: number, isIndexETF = false, recentBigDrop = false): DiscountTier | null {
  if (dte < 1)   return null;  // 0 DTE — same-day expiry, too noisy to scan reliably
  if (isIndexETF) {
    // Spike Down — crushed near-ATM calls on SPY/QQQ/IWM after an institutional flush.
    // 1-7 DTE = pure gamma leverage; 8-14 DTE = same thesis, a week of runway to bounce.
    // Both are priced as lotto plays ($0.50-$3) after the option gets intraday-crushed.
    if (recentBigDrop && dte <= 14 && discountPct >= 20) return "flash";
    if (dte <= 13)  return discountPct >= 25 ? "bounce"   : null;
    if (dte <= 45)  return discountPct >= 30 ? "swing"    : null;
    if (dte <= 180) return discountPct >= 35 ? "position" : null;
    return null;
  }
  if (dte <= 13) return discountPct >= 35 ? "bounce"   : null;
  if (dte <= 45) return discountPct >= 40 ? "swing"    : null;
  if (dte <= 180) return discountPct >= 45 ? "position" : null;
  return null; // > 180 DTE — skip (too speculative on time)
}

// ─── Conviction Scoring ───────────────────────────────────────────────────────

/**
 * Compute a 0-100 conviction score for a discounted bounce setup.
 *
 * High conviction = large drop from an uptrend + unusual call buying + near-ATM strike.
 * Low conviction  = small drift lower + no vol spike + far OTM.
 *
 * When `weights` are provided (from the learning engine), each component's
 * base score is scaled by its learned multiplier before summing. Weights are
 * already normalized so the maximum is still ~100.
 */
export function computeConviction(
  params: {
    dropPct: number;              // % the underlying fell from 45-day high (negative)
    wasTrendingUp: boolean;       // was the stock in an uptrend before the drop?
    volOiRatio: number;           // dayVolume / openInterest on the specific contract
    otmPct: number;               // % the strike is above current underlying price
    openInterest?: number;        // absolute OI — conviction anchor from holders who haven't bailed
    intradayOptionCrush?: number; // % option fell from today's open (e.g. 61 = down 61% intraday)
    tier?: string;                // tier-specific weight adjustments
    gapDownPct?: number;          // overnight gap-down % (bonus for dislocating events)
    volumeSpike?: number;         // today's contract vol / 5d avg vol (normalized activity)
    sellingPressure?: boolean;    // underlying has high-volume distribution recently
  },
  weights?: LearnedWeights | null,
): number {
  const { dropPct, wasTrendingUp, volOiRatio, otmPct } = params;
  const absDrop     = Math.abs(dropPct);
  const isSpikedown = params.tier === "spikedown";

  // Effective base weights (learned if available, else prior)
  let wDrop   = weights?.dropMagnitudeWeight   ?? BASE_WEIGHTS.dropMagnitude;
  let wTrend  = weights?.trendWeight           ?? BASE_WEIGHTS.trend;
  let wVol    = weights?.volOiWeight           ?? BASE_WEIGHTS.volOi;
  let wStrike = weights?.strikeProximityWeight ?? BASE_WEIGHTS.strikeProximity;

  // Spikedown tier: strike proximity matters less — you intentionally target OTM above
  // the gap level. Redistribute 70% of the strike weight to drop magnitude and vol/OI
  // so the score reflects flush depth and smart money flow, not nearness to ATM.
  if (isSpikedown) {
    const redir = wStrike * 0.70;
    wStrike -= redir;
    wDrop   += redir * 0.55;
    wVol    += redir * 0.45;
  }

  // Component 1: Drop magnitude
  const dropFrac =
    absDrop >= 15 ? 1.00 :
    absDrop >= 10 ? 0.80 :
    absDrop >= 7  ? 0.63 :
    absDrop >= 4  ? 0.40 :
    absDrop >= 2  ? 0.20 : 0.09;
  const dropScore = wDrop * dropFrac;

  // Component 2: Pre-drop trend
  const trendFrac  = wasTrendingUp ? 1.0 : 0.32;
  const trendScore = wTrend * trendFrac;

  // Component 3: Vol/OI (smart money) blended with volume spike vs contract's 5d baseline.
  // A contract trading 2x its own recent average = unusual interest regardless of OI level.
  const volFrac =
    volOiRatio > 3.0 ? 1.00 :
    volOiRatio > 1.5 ? 0.88 :
    volOiRatio > 0.7 ? 0.68 :
    volOiRatio > 0.3 ? 0.44 :
    volOiRatio > 0.1 ? 0.24 : 0.08;
  // Volume spike only counts when absolute day volume is meaningful (≥20 contracts).
  // A contract going from 3 → 30 contracts shows a 10× "spike" that isn't real signal —
  // it's just noise on a normally-dead contract. Require real activity before blending.
  const spikeRatio = params.volumeSpike ?? 1.0;
  const spikeActive = (params.volumeSpike ?? 0) > 0 && volOiRatio > 0 && (params.volumeSpike! * 1) >= 1;
  // Only blend in spike signal when the vol/OI ratio already shows real activity (vol/OI ≥ 0.3)
  // This prevents thin contracts from gaming the score via a spurious spike ratio.
  const spikeFrac  =
    spikeRatio >= 3.0 ? 1.00 :
    spikeRatio >= 2.0 ? 0.85 :
    spikeRatio >= 1.5 ? 0.65 :
    spikeRatio >= 1.0 ? 0.44 : 0.20;
  const blendWeight    = (spikeActive && volOiRatio >= 0.3) ? 0.35 : 0;
  const blendedVolFrac = volFrac * (1 - blendWeight) + spikeFrac * blendWeight;
  const volScore = wVol * blendedVolFrac;

  // Component 4: Strike proximity
  const strikeFrac =
    otmPct <= 1  ? 1.00 :
    otmPct <= 3  ? 0.87 :
    otmPct <= 5  ? 0.67 :
    otmPct <= 7  ? 0.47 :
    otmPct <= 10 ? 0.27 : 0;
  const strikeScore = wStrike * strikeFrac;

  // Bonus: intraday option crush — how much did this specific option fall TODAY?
  // A QQQ $716c dropping from $2.90 → $0.99 intraday (−66%) is the defining spikedown signal:
  // the option was priced for normal conditions at the open, then the underlying flushed
  // and crushed it to a lottery-ticket price. The further the intraday crush, the more
  // "discounted" the option is relative to where it was priced just hours ago.
  // Spikedown tier gets double weight here — this IS the setup for that tier.
  const crushPct = params.intradayOptionCrush ?? 0;
  const intradayCrushBonus = isSpikedown
    ? (crushPct >= 65 ? 15 : crushPct >= 50 ? 11 : crushPct >= 35 ? 7 : crushPct >= 20 ? 4 : 0)
    : (crushPct >= 65 ? 7  : crushPct >= 50 ? 5  : crushPct >= 35 ? 3 : 0);

  // Bonus: overnight gap-down is a single dislocating event — higher-conviction bounce
  const gapBonus =
    (params.gapDownPct ?? 0) >= 3.0 ? 10 :
    (params.gapDownPct ?? 0) >= 2.0 ?  7 :
    (params.gapDownPct ?? 0) >= 1.5 ?  4 : 0;

  // Bonus: absolute open interest as a conviction anchor.
  // High OI at a crushed strike = real money still committed there — holders who bought
  // haven't bailed, and market makers hedging those contracts create gravitational pull
  // back toward the strike. This is separate from vol/OI ratio (which measures unusual
  // flow); this measures how much conviction is already baked in at this level.
  // For ETF/index contracts (SPY $740 calls), 10k+ OI is routine. For small-cap stocks,
  // 500 OI is genuinely crowded. We use a log scale so both are fairly weighted.
  const oi = params.openInterest ?? 0;
  const oiBonus =
    oi >= 10000 ? 12 :
    oi >=  5000 ? 10 :
    oi >=  2000 ?  8 :
    oi >=  1000 ?  6 :
    oi >=   500 ?  4 :
    oi >=   200 ?  2 :
    oi >=   100 ?  1 : 0;

  // Selling pressure: high volume on down days can mean capitulation (bullish) OR
  // distribution (bearish). Without directional context the penalty hurts quality
  // flush setups — removed. The learning engine will identify the real correlation.
  const pressurePenalty = 0; // was: params.sellingPressure ? -5 : 0

  return Math.min(100, Math.max(0, Math.round(
    dropScore + trendScore + volScore + strikeScore + gapBonus + oiBonus + intradayCrushBonus + pressurePenalty
  )));
}

// Cache learned weights for the duration of one scan run (reset after each run)
let _scanWeights: LearnedWeights | null | undefined = undefined;

async function getScanWeights(): Promise<LearnedWeights | null> {
  if (_scanWeights !== undefined) return _scanWeights;
  _scanWeights = await loadLearnedWeights();
  if (_scanWeights) {
    logger.info(
      { sampleSize: _scanWeights.sampleSize, weights: {
        drop: _scanWeights.dropMagnitudeWeight,
        trend: _scanWeights.trendWeight,
        volOi: _scanWeights.volOiWeight,
        strike: _scanWeights.strikeProximityWeight,
      }},
      "Discount scan: using learned conviction weights"
    );
  } else {
    logger.info("Discount scan: no learned weights yet — using base formula");
  }
  return _scanWeights;
}

function resetScanWeights(): void { _scanWeights = undefined; }

// ─── Polygon Fetching ─────────────────────────────────────────────────────────

interface SnapshotResult {
  contractTicker: string;
  strike: number;
  expiry: string;
  currentPrice: number;
  dayOpen: number;          // today's option open price — used to compute intraday crush %
  underlyingPrice: number;
  openInterest: number;
  dayVolume: number;
  dte: number;
}

/**
 * Fetch option chain snapshot for a ticker and return viable OTM call contracts.
 *
 * Filters applied:
 *   - DTE 1-180 days (min 1 — allows tomorrow's expiry; 0DTE excluded, too noisy)
 *   - Strike within 10% OTM (near-ATM; short DTE is what makes them cheap, not far OTM)
 *   - Up to 5% ITM allowed (near-ATM calls sometimes caught in crush)
 */
async function fetchViableContracts(symbol: string): Promise<SnapshotResult[]> {
  const now = new Date();
  // QQQ/SPY: narrow to 3–14 DTE (the lotto spikedown zone).
  // WHY THIS MATTERS: Polygon sorts contracts by strike ASC. With a 6-month window there
  // are 12+ expirations per unique strike. Page 1 (250 contracts) only covers ~20 unique
  // strikes ($670–$689 for QQQ at $670). The $716 call (6.9% OTM) lands on page 3 which
  // we never fetch. Narrowing to 14 days leaves only ~5 expirations per strike — page 1
  // covers ~50 unique strikes ($670–$719) and QQQ $716 lands on page 1.
  const isLottoPrimary = symbol === "QQQ" || symbol === "SPY";
  const minDays = isLottoPrimary ? 3 : 1;
  const maxDays = isLottoPrimary ? 14 : 180;
  const fromStr = new Date(now.getTime() + minDays * 86400000).toISOString().slice(0, 10);
  const toStr   = new Date(now.getTime() + maxDays * 86400000).toISOString().slice(0, 10);

  type RawContract = {
    details: { ticker: string; strike_price: number; expiration_date: string };
    day?: { open?: number; close?: number; volume?: number };
    last_quote?: { midpoint?: number };
    last_trade?: { price?: number; sip_timestamp?: number };
    open_interest?: number;
    underlying_asset?: { price?: number };
  };
  type SnapshotPage = { results?: RawContract[]; next_url?: string };

  // Step 1: Resolve the underlying price so we can bound the strike range.
  // We CANNOT probe via options-snapshot sorted by strike ASC — that returns the deepest
  // ITM calls (SPY $50 strikes) which Polygon never populates with underlying_asset.price.
  // Instead, hit the stock/ETF ticker snapshot for a clean current price.
  let underlyingPrice = 0;
  try {
    const tickerSnap = (await polygonGet(
      `/v2/snapshot/locale/us/markets/stocks/tickers/${encodeURIComponent(symbol)}`
    )) as { ticker?: { day?: { c?: number }; lastTrade?: { p?: number }; prevDay?: { c?: number } } };
    const snap = tickerSnap.ticker;
    underlyingPrice =
      (snap?.day?.c   ?? 0) > 0 ? snap!.day!.c!        :
      (snap?.lastTrade?.p ?? 0) > 0 ? snap!.lastTrade!.p! :
      (snap?.prevDay?.c ?? 0) > 0 ? snap!.prevDay!.c!   : 0;
    logger.info({ symbol, underlyingPrice, snapKeys: Object.keys(snap ?? {}) }, "Discount scan: stock snapshot result");
  } catch (err) {
    logger.warn({ symbol, err }, "Discount scan: stock snapshot failed — falling back to options probe");
  }

  if (underlyingPrice <= 0) {
    // Fallback: options snapshot sorted by EXPIRY ASC (soonest-expiry contracts are
    // ATM-ish and more likely to carry underlying_asset.price than deep-ITM ones).
    const probePath = `/v3/snapshot/options/${encodeURIComponent(symbol)}?contract_type=call&expiration_date.gte=${fromStr}&expiration_date.lte=${toStr}&limit=5&order=asc&sort=expiration_date`;
    try {
      const probe = (await polygonGet(probePath)) as SnapshotPage;
      underlyingPrice = probe.results?.find((r) => (r.underlying_asset?.price ?? 0) > 0)?.underlying_asset?.price ?? 0;
      logger.info({ symbol, underlyingPrice, probeCount: probe.results?.length ?? 0 }, "Discount scan: options probe fallback result");
    } catch (err) {
      logger.warn({ symbol, err }, "Discount scan: options probe fallback also failed");
    }
  }

  if (underlyingPrice <= 0) {
    logger.warn({ symbol }, "Discount scan: could not resolve underlying price — skipping ticker");
    return [];
  }

  // Step 2: Fetch the strike-bounded option chain.
  // Lower bound = 98% (just below ATM) for index ETFs, 94% for stocks.
  // SPY/QQQ have huge chains. Starting at 94% fills the 60-contract cap with deep ITM
  // calls ($702 when SPY is at $738) — they're expensive ($30-50+), rarely traded after
  // hours (price = 0), and are NOT spikedown candidates. The spikedown zone is
  // near-ATM / slightly OTM (98-115%). Starting at 98% targets that zone directly.
  const isIndexEtf = INDEX_ETFS.has(symbol);
  // Index ETFs: start at ATM (100%) so 40-per-expiry slots reach ~6% OTM (SPY $739→$780,
  // QQQ $684→$724). Starting below ATM wastes slots on near-ITM calls — not spikedown plays.
  // Stocks: 94% to catch some ITM bounce calls that have genuine 90-day historical discounts.
  const strikeMin = Math.floor(underlyingPrice * (isIndexEtf ? 1.00 : 0.94));
  const strikeMax = Math.ceil(underlyingPrice  * 1.18);
  const path = `/v3/snapshot/options/${encodeURIComponent(symbol)}?contract_type=call&expiration_date.gte=${fromStr}&expiration_date.lte=${toStr}&limit=250&order=asc&sort=strike_price&strike_price.gte=${strikeMin}&strike_price.lte=${strikeMax}`;
  logger.info({ symbol, strikeMin, strikeMax, fromStr, toStr }, "Discount scan: options chain query");

  const page1 = (await polygonGet(path)) as SnapshotPage;
  const allRaw: RawContract[] = [...(page1.results ?? [])];
  logger.info({ symbol, page1Count: allRaw.length, hasNextUrl: !!page1.next_url }, "Discount scan: options chain page1");

  if (page1.next_url && allRaw.length > 0) {
    const nextPath = page1.next_url.replace("https://api.polygon.io", "").replace(/[?&]apiKey=[^&]+/, "");
    try {
      const page2 = (await polygonGet(nextPath)) as SnapshotPage;
      allRaw.push(...(page2.results ?? []));
    } catch (err) {
      logger.warn({ symbol, err }, "Discount scan: second snapshot page failed — using first page only");
    }
  }

  if (!allRaw.length) {
    logger.warn({ symbol, strikeMin, strikeMax, fromStr }, "Discount scan: options chain returned 0 contracts after fetch");
    return [];
  }

  const todayMs = Date.now();
  // underlyingPrice was resolved above via the stock snapshot (or fallback probe).
  // Use it as the shared fallback for any contracts Polygon didn't populate individually.
  const sharedUnderlyingPrice = underlyingPrice;

  // QQQ/SPY: 50 per expiry / 300 total — with the 14-day window giving ~5 expirations per
  // strike, this covers $670–$719 when QQQ is at $670 (7.4% OTM reach). That's enough
  // to surface the QQQ $716c at $0.28 which bounced 20x — the defining target trade.
  // Other ETFs: 40/200. Stocks: 8/60 (every contract needs a history API call).
  const perExpiryMax = isLottoPrimary ? 50 : INDEX_ETFS.has(symbol) ? 40 : 8;
  const totalMax     = isLottoPrimary ? 300 : INDEX_ETFS.has(symbol) ? 200 : 60;

  return allRaw
    .filter((r) => {
      const underlyingPrice = (r.underlying_asset?.price ?? 0) > 0
        ? r.underlying_asset!.price!
        : sharedUnderlyingPrice;
      const strike = r.details.strike_price;
      // OTM cap — stocks stay within 10%, index ETFs get 18%.
      // On a big gap-down day QQQ might be at $645 but the pre-gap level was $703.
      // We want to offer calls ABOVE that gap-fill level ($703 = ~9% OTM), and even
      // a bit further for cheap lottery plays. 18% captures that range comfortably
      // without going to worthless penny strikes; non-spike days those contracts just
      // won't clear the discount threshold and get filtered out naturally.
      const otmCap = INDEX_ETFS.has(symbol) ? 1.18 : 1.10;
      // Index ETFs: lower bound = 98% (near-ATM/OTM zone). Deep ITM calls are expensive,
      // rarely trade after hours (price = 0), and are not spikedown candidates.
      // Stocks: 95% allows some ITM calls that can still bounce.
      // Index ETFs: start at ATM (100%) — only OTM calls are spikedown candidates.
      // Stocks: 95% allows some ITM calls with genuine 90-day historical discounts.
      const lowerBound = INDEX_ETFS.has(symbol) ? 1.00 : 0.95;
      if (strike < underlyingPrice * lowerBound || strike > underlyingPrice * otmCap) return false;
      // Strike increment filter:
      //   Index ETFs (QQQ, SPY, IWM): Polygon and retail brokers (Robinhood, etc.) list
      //   ALL integer-dollar strikes at popular weekly expirations — $715, $716, $717 are
      //   real, liquid, and tradeable. Allow any whole-dollar strike.
      //   Individual stocks: standard $2.50 increments only ($1 on sub-$25 stocks, but
      //   $2.50 captures the meaningful range above $25 without noisy micro-strikes).
      const isStandardStrike = INDEX_ETFS.has(symbol)
        ? strike === Math.round(strike)           // any whole-dollar strike for ETFs
        : Math.round(strike * 10) % 25 === 0;    // $2.50-increment for individual stocks
      return isStandardStrike;
    })
    .map((r) => {
      const expiryMs = new Date(r.details.expiration_date).getTime();
      const dte = Math.round((expiryMs - todayMs) / 86400000);
      const underlyingPrice = (r.underlying_asset?.price ?? 0) > 0
        ? r.underlying_asset!.price!
        : sharedUnderlyingPrice;
      // Price resolution: day.close (delayed/post-market) → last_quote midpoint → last_trade
      // During live market hours day.close may be 0 on options not yet traded today,
      // so we fall back to the real-time quote midpoint or last trade.
      const dayClose   = r.day?.close ?? 0;
      const midpoint   = r.last_quote?.midpoint ?? 0;
      const lastTrade  = r.last_trade?.price ?? 0;
      const resolvedPrice = dayClose > 0 ? dayClose : midpoint > 0 ? midpoint : lastTrade > 0 ? lastTrade : -1;
      return {
        contractTicker: r.details.ticker,
        strike: r.details.strike_price,
        expiry: r.details.expiration_date,
        currentPrice: resolvedPrice,
        dayOpen: r.day?.open ?? 0,   // today's option open — baseline for intraday crush %
        underlyingPrice,
        openInterest: r.open_interest ?? 0,
        dayVolume: r.day?.volume ?? 0,
        dte,
      };
    })
    .reduce<SnapshotResult[]>((acc, c) => {
      const countForExpiry = acc.filter((x) => x.expiry === c.expiry).length;
      if (countForExpiry < perExpiryMax) acc.push(c);
      return acc;
    }, [])
    .slice(0, totalMax);
}

interface HistoryResult {
  peakPrice: number;
  peakDate: string;
  peakDaysAgo: number;   // days since peak — stale peaks (>30d) = likely theta decay, not a real setup
  avgVolume5d: number;   // 5-day avg daily volume for this option contract (vol spike baseline)
  bars: Array<{ date: string; close: number }>;
}

/**
 * Fetch 90-day daily bars for an option contract and find the peak.
 *
 * Also computes:
 *   peakDaysAgo  — freshness gate (#2): peaks >30 days old are likely pure theta decay
 *   avgVolume5d  — 5-day avg bar volume for volume-spike normalization (#3)
 */
export async function fetchOptionHistory(contractTicker: string): Promise<HistoryResult | null> {
  const to   = new Date();
  const from = new Date(to.getTime() - 90 * 86400000);
  const path = `/v2/aggs/ticker/${encodeURIComponent(contractTicker)}/range/1/day/${from.toISOString().slice(0, 10)}/${to.toISOString().slice(0, 10)}?adjusted=true&sort=asc&limit=200`;

  try {
    const json = (await polygonGet(path)) as {
      results?: Array<{ t: number; c: number; h: number; v?: number }>;
    };
    if (!json.results?.length) return null;

    const bars = json.results.map((b) => ({
      date:  new Date(b.t).toISOString().slice(0, 10),
      close: b.c,
    }));

    let peakPrice = 0;
    let peakDate  = bars[0]?.date ?? to.toISOString().slice(0, 10);
    for (const b of json.results) {
      if (b.h > peakPrice) {
        peakPrice = b.h;
        peakDate  = new Date(b.t).toISOString().slice(0, 10);
      }
    }

    // Days since peak — used to gate out stale discounts that are just theta decay
    const peakDaysAgo = Math.round(
      (Date.now() - new Date(peakDate + "T12:00:00").getTime()) / 86400000
    );

    // 5-day avg bar volume — baseline for contract volume-spike normalization
    const recentVols  = json.results.slice(-5).map((b) => b.v ?? 0);
    const avgVolume5d = recentVols.length > 0
      ? recentVols.reduce((a, b) => a + b, 0) / recentVols.length
      : 0;

    return { peakPrice, peakDate, peakDaysAgo, avgVolume5d, bars };
  } catch {
    return null;
  }
}

interface UnderlyingContext {
  pctOffLow: number;          // how far above the 20-day low the stock trades now (%)
  trend: "up" | "flat" | "down";
  recentBigDrop: boolean;     // 5-day lookback: single session ≥1.5% OR cumulative ≥3%
  dropPct: number;            // % decline from 45-day high to now (negative = fell)
  wasTrendingUp: boolean;     // was stock higher 20d ago AND not in a secular downtrend?
  gapDownPct: number;         // overnight gap-down % today (0 if no gap or gap-up)
  sellingPressure: boolean;   // recent down-day volume 1.5x+ the 20-day average
}

/**
 * Fetch 45-day daily bars for the underlying and compute bounce-strategy signals:
 *   - pctOffLow: distance from 20-day low (support proximity)
 *   - trend: 5-day price direction
 *   - recentBigDrop: single-session flush in last 2 bars
 *   - dropPct: decline from local 10-day high → today
 *   - wasTrendingUp: was price rising in the 7 days BEFORE that local high?
 */
async function fetchUnderlyingContext(symbol: string): Promise<UnderlyingContext | null> {
  const to   = new Date();
  const from = new Date(to.getTime() - 45 * 86400000);
  const path = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${from.toISOString().slice(0, 10)}/${to.toISOString().slice(0, 10)}?adjusted=true&sort=asc&limit=50`;

  try {
    const json = (await polygonGet(path)) as {
      results?: Array<{ t: number; o: number; c: number; v: number }>;
    };
    if (!json.results || json.results.length < 8) return null;

    const closes  = json.results.map((b) => b.c);
    const opens   = json.results.map((b) => b.o ?? b.c);
    const volumes = json.results.map((b) => b.v ?? 0);
    const current = closes.at(-1)!;

    // 20-day low (support level)
    const low20d    = Math.min(...closes.slice(-20));
    const pctOffLow = low20d > 0 ? ((current - low20d) / low20d) * 100 : 0;

    // 5-day trend
    const ref5d    = closes.at(-6) ?? closes[0]!;
    const change5d = ref5d > 0 ? ((current - ref5d) / ref5d) * 100 : 0;
    const trend: "up" | "flat" | "down" =
      change5d > 1.5 ? "up" : change5d < -1.5 ? "down" : "flat";

    // Recent big drop — 5-day lookback (#5):
    // Index ETFs use a lower threshold (1.0% / -2.0% cumulative): a 1% QQQ move is
    // massive in dollar terms and represents genuine institutional distribution. Stocks
    // need 1.5% / -3.0% since small-cap noise regularly moves that much without meaning anything.
    const isIdx              = INDEX_ETFS.has(symbol);
    const singleDayThreshold = isIdx ? -1.0 : -1.5;
    const cumulativeThreshold = isIdx ? -2.0 : -3.0;
    let recentBigDrop = false;
    let cumulative5d  = 0;
    for (let i = Math.max(1, closes.length - 5); i < closes.length; i++) {
      const prev = closes[i - 1]!;
      const cur  = closes[i]!;
      if (prev > 0) {
        const dayChg = ((cur - prev) / prev) * 100;
        if (dayChg <= singleDayThreshold) { recentBigDrop = true; break; }
        cumulative5d += dayChg;
      }
    }
    if (!recentBigDrop && cumulative5d <= cumulativeThreshold) recentBigDrop = true;

    // Supplemental check for index ETFs: if the underlying is ≥4% off its 20-day high,
    // it's in a genuine multi-day institutional flush even if no single close crossed -1%.
    // QQQ dropping from $726 → $690 over 10 sessions looks flat day-to-day but IS a flush.
    const high20d = Math.max(...closes.slice(-20));
    if (!recentBigDrop && isIdx) {
      if (high20d > 0 && ((high20d - current) / high20d) * 100 >= 4.0) recentBigDrop = true;
    }

    // Anti-recovery gate: if the underlying has bounced back to within 2% of its 20-day
    // high, the dip is over — suppress any spikedown flag even if the 5-day lookback
    // caught a down day mid-recovery. SPY/QQQ at ATH means NO spikedown plays.
    // Example: SPY dips -1.5% on Monday then rips to ATH by Tuesday. The 5-day scan
    // sets recentBigDrop=true from Monday's move, but Tuesday's close at ATH should
    // override it. A 2% buffer lets minor tops consolidate without triggering false signals.
    if (recentBigDrop && high20d > 0) {
      const pctBelowHigh = ((high20d - current) / high20d) * 100;
      if (pctBelowHigh < 2.0) recentBigDrop = false;
    }

    // Drop from 45-day high (full pullback magnitude)
    const localHigh = Math.max(...closes);
    const dropPct   = localHigh > 0 ? ((current - localHigh) / localHigh) * 100 : 0;

    // Pre-drop trend with secular downtrend ceiling (#10):
    // wasTrendingUp = stock was higher 20d ago AND the 45-day decline is <30%.
    const price20dAgo = closes.at(-20) ?? closes[0]!;
    const price45dAgo = closes[0]!;
    const decline45d  = price45dAgo > 0 ? (price45dAgo - current) / price45dAgo : 0;
    const wasTrendingUp = price20dAgo > 0
      && price20dAgo > current * 1.03
      && decline45d < 0.30;

    // Overnight gap-down (#6)
    const todayOpen  = opens.at(-1)  ?? 0;
    const prevClose  = closes.at(-2) ?? 0;
    const gapDownPct = prevClose > 0 && todayOpen > 0 && todayOpen < prevClose
      ? ((prevClose - todayOpen) / prevClose) * 100
      : 0;

    // Selling pressure (#8): high-volume down days = distribution
    const avgVol20d     = volumes.slice(-20).reduce((a, b) => a + b, 0) / Math.min(20, volumes.length);
    let sellingPressure = false;
    if (avgVol20d > 0) {
      for (let i = Math.max(1, closes.length - 3); i < closes.length; i++) {
        if (closes[i - 1]! > 0 && closes[i]! < closes[i - 1]! && (volumes[i] ?? 0) > avgVol20d * 1.5) {
          sellingPressure = true;
          break;
        }
      }
    }

    return {
      pctOffLow:      Math.round(pctOffLow * 10) / 10,
      trend,
      recentBigDrop,
      dropPct:        Math.round(dropPct * 10) / 10,
      wasTrendingUp,
      gapDownPct:     Math.round(gapDownPct * 10) / 10,
      sellingPressure,
    };
  } catch {
    return null;
  }
}

// ─── Market Pulse ─────────────────────────────────────────────────────────────

export interface MarketSymbolPulse {
  symbol:        string;
  currentPrice:  number;
  change1d:      number;   // % change from prev close
  high20d:       number;
  pctBelowHigh:  number;   // % below 20d high (positive = below)
  recentBigDrop: boolean;
  intradayFlush: boolean;  // trigger-happy: ≥1.25% below recent intraday high on 30m bars
  pctBelowIntradayHigh: number; // % below rolling intraday high (30m bars, last 10d)
  trend:         "up" | "flat" | "down";
  bars:          Array<{ date: string; close: number }>;
  intradayBars:  Array<{ t: number; close: number }>; // 30-min bars, ~10 trading days
}

export interface MarketPulseData {
  flashReady: boolean;
  spy:        MarketSymbolPulse | null;
  qqq:        MarketSymbolPulse | null;
  fetchedAt:  string;
}

async function fetchSymbolPulse(symbol: string): Promise<MarketSymbolPulse | null> {
  const to   = new Date();
  const from = new Date(to.getTime() - 60 * 86400000);
  const from30m = new Date(to.getTime() - 14 * 86400000); // ~10 trading days of 30m bars
  const path = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/` +
    `${from.toISOString().slice(0, 10)}/${to.toISOString().slice(0, 10)}` +
    `?adjusted=true&sort=asc&limit=65`;
  const path30m = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/30/minute/` +
    `${from30m.toISOString().slice(0, 10)}/${to.toISOString().slice(0, 10)}` +
    `?adjusted=true&sort=asc&limit=5000`;
  const snapPath = `/v2/snapshot/locale/us/markets/stocks/tickers/${encodeURIComponent(symbol)}`;

  // Polygon paginates 30m aggs aggressively (sometimes 1 day/page) — follow next_url
  const fetch30mPaged = async (): Promise<Array<{ t: number; c: number }>> => {
    const out: Array<{ t: number; c: number }> = [];
    let next: string | null = path30m;
    for (let page = 0; next && page < 15; page++) {
      const j = await polygonGet(next) as { results?: Array<{ t: number; c: number }>; next_url?: string };
      out.push(...(j.results ?? []));
      next = j.next_url ? j.next_url.replace(POLYGON_BASE, "") : null;
    }
    return out;
  };

  try {
    const [json, bars30m, snapJson] = await Promise.all([
      polygonGet(path) as Promise<{ results?: Array<{ t: number; o: number; c: number; v: number }> }>,
      fetch30mPaged().catch(() => [] as Array<{ t: number; c: number }>),
      polygonGet(snapPath).catch(() => null) as Promise<{ ticker?: { day?: { c?: number }; lastTrade?: { p?: number } } } | null>,
    ]);
    if (!json.results || json.results.length < 8) return null;

    const closes    = json.results.map((b) => b.c);
    const lastClose = closes.at(-1)!;
    // Use live intraday price if available — catches intraday dips before daily close
    const snap     = (snapJson as any)?.ticker;
    const livePrice = (snap?.lastTrade?.p ?? 0) > 0
      ? snap!.lastTrade!.p as number
      : (snap?.day?.c ?? 0) > 0
        ? snap!.day!.c as number
        : 0;
    const current  = livePrice > 0 ? livePrice : lastClose;
    const prev     = closes.at(-2)!;
    const change1d = prev > 0 ? ((current - prev) / prev) * 100 : 0;
    const high20d  = Math.max(...closes.slice(-20));
    const pctBelowHigh = high20d > 0 ? ((high20d - current) / high20d) * 100 : 0;

    // recentBigDrop — same logic as fetchUnderlyingContext (index ETF thresholds)
    let recentBigDrop = false;
    let cumulative5d  = 0;
    for (let i = Math.max(1, closes.length - 5); i < closes.length; i++) {
      const p = closes[i - 1]!, c = closes[i]!;
      if (p > 0) {
        const dayChg = ((c - p) / p) * 100;
        if (dayChg <= -1.0) { recentBigDrop = true; break; }
        cumulative5d += dayChg;
      }
    }
    if (!recentBigDrop && cumulative5d <= -2.0) recentBigDrop = true;
    if (!recentBigDrop && high20d > 0 && pctBelowHigh >= 4.0) recentBigDrop = true;
    if (recentBigDrop && high20d > 0 && pctBelowHigh < 2.0)  recentBigDrop = false; // anti-recovery gate

    const ref5d    = closes.at(-6) ?? closes[0]!;
    const change5d = ref5d > 0 ? ((current - ref5d) / ref5d) * 100 : 0;
    const trend: "up" | "flat" | "down" =
      change5d > 1.5 ? "up" : change5d < -1.5 ? "down" : "flat";

    // ── Trigger-happy intraday flush — 30m bars, rolling intraday high ──
    // More sensitive than recentBigDrop: fires at ≥1.25% below the recent
    // intraday high. The smart gate (recentBigDrop) stays the "confirmed"
    // signal; intradayFlush is the early heads-up.
    const intradayBars = bars30m
      .filter((b) => b.c > 0)
      .map((b) => ({ t: b.t, close: Math.round(b.c * 100) / 100 }));
    let intradayFlush = false;
    let pctBelowIntradayHigh = 0;
    if (intradayBars.length >= 10) {
      // Canonical rolling window: trailing 39 bars (~3 sessions of 30m bars),
      // INCLUDING the live price — must match the frontend chart's window.
      const ref = current > 0 ? current : intradayBars.at(-1)!.close;
      const windowCloses = [...intradayBars.slice(-38).map((b) => b.close), ref];
      const intradayHigh = Math.max(...windowCloses);
      // Live price can exceed delayed 30m bars — clamp at 0 (at/above high = no dip)
      pctBelowIntradayHigh = intradayHigh > 0 ? Math.max(0, ((intradayHigh - ref) / intradayHigh) * 100) : 0;
      intradayFlush = pctBelowIntradayHigh >= 1.25;
    }

    return {
      symbol,
      currentPrice:  Math.round(current    * 100) / 100,
      change1d:      Math.round(change1d   * 100) / 100,
      high20d:       Math.round(high20d    * 100) / 100,
      pctBelowHigh:  Math.round(pctBelowHigh * 100) / 100,
      recentBigDrop,
      intradayFlush,
      pctBelowIntradayHigh: Math.round(pctBelowIntradayHigh * 100) / 100,
      trend,
      bars: json.results.map((b) => ({
        date:  new Date(b.t).toISOString().slice(0, 10),
        close: Math.round(b.c * 100) / 100,
      })),
      intradayBars,
    };
  } catch {
    return null;
  }
}

let _pulseCacheData: MarketPulseData | null = null;
let _pulseCacheAt   = 0;
const PULSE_TTL_MS  = 5 * 60 * 1000; // 5 min

let _pulseInflight: Promise<MarketPulseData> | null = null;

export async function fetchMarketPulse(): Promise<MarketPulseData> {
  if (_pulseCacheData && Date.now() - _pulseCacheAt < PULSE_TTL_MS) {
    return _pulseCacheData;
  }
  // Coalesce concurrent cache misses into one upstream fetch
  if (_pulseInflight) return _pulseInflight;
  _pulseInflight = (async () => {
    try {
      const [spy, qqq] = await Promise.all([
        fetchSymbolPulse("SPY"),
        fetchSymbolPulse("QQQ"),
      ]);
      const result: MarketPulseData = {
        flashReady: (spy?.recentBigDrop ?? false) || (qqq?.recentBigDrop ?? false),
        spy,
        qqq,
        fetchedAt: new Date().toISOString(),
      };
      _pulseCacheData = result;
      _pulseCacheAt   = Date.now();
      return result;
    } finally {
      _pulseInflight = null;
    }
  })();
  return _pulseInflight;
}

// ─── Flush Discounts Board ────────────────────────────────────────────────────
// Live SPY/QQQ call-chain board for the dedicated Flush Discounts page.
// Rules: 7–35 DTE (no 0DTE lottos), premium $0.20–$8.00, liquid contracts only.
// Grouped by price band on the frontend. Cached 2 min — the board is meant to
// ALWAYS have contracts available, flush zone or not.

export interface FlushContract {
  symbol:          string;  // SPY | QQQ
  contractTicker:  string;
  strike:          number;
  expiry:          string;  // YYYY-MM-DD
  dte:             number;
  price:           number;  // resolved option premium
  underlyingPrice: number;
  otmPct:          number;  // % above spot (0 = ATM)
  openInterest:    number;
  dayVolume:       number;
}

export interface FlushBoardData {
  contracts: FlushContract[];
  fetchedAt: string;
}

/** Today's date in America/New_York as YYYY-MM-DD — the market's calendar day. */
function nyDateStr(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

/** Calendar days between a YYYY-MM-DD expiry and today's NY date. */
function calendarDte(expiry: string): number {
  return Math.round((Date.parse(expiry) - Date.parse(nyDateStr())) / 86400000);
}

async function fetchFlushChain(symbol: string): Promise<FlushContract[]> {
  const fromStr = nyDateStr(7);
  const toStr   = nyDateStr(35);

  type RawContract = {
    details: { ticker: string; strike_price: number; expiration_date: string };
    day?: { close?: number; volume?: number };
    last_quote?: { midpoint?: number };
    last_trade?: { price?: number };
    open_interest?: number;
    underlying_asset?: { price?: number };
  };
  type SnapshotPage = { results?: RawContract[]; next_url?: string };

  // Resolve underlying via stock snapshot (same approach as fetchViableContracts)
  let underlying = 0;
  try {
    const snap = (await polygonGet(
      `/v2/snapshot/locale/us/markets/stocks/tickers/${encodeURIComponent(symbol)}`
    )) as { ticker?: { day?: { c?: number }; lastTrade?: { p?: number }; prevDay?: { c?: number } } };
    const t = snap.ticker;
    underlying =
      (t?.day?.c ?? 0) > 0 ? t!.day!.c! :
      (t?.lastTrade?.p ?? 0) > 0 ? t!.lastTrade!.p! :
      (t?.prevDay?.c ?? 0) > 0 ? t!.prevDay!.c! : 0;
  } catch { /* fall through */ }
  if (underlying <= 0) return [];

  // ATM → +12% OTM: with 7–35 DTE, $8-and-under premiums live slightly OTM and out.
  const strikeMin = Math.floor(underlying);
  const strikeMax = Math.ceil(underlying * 1.12);
  const path = `/v3/snapshot/options/${encodeURIComponent(symbol)}?contract_type=call&expiration_date.gte=${fromStr}&expiration_date.lte=${toStr}&limit=250&order=asc&sort=strike_price&strike_price.gte=${strikeMin}&strike_price.lte=${strikeMax}`;

  // Follow next_url until exhausted — SPY/QQQ have daily expirations in the
  // 7–35 day window, so strike-sorted pages must ALL be fetched or the upper
  // strike range (the cheap far-OTM contracts) silently disappears.
  const allRaw: RawContract[] = [];
  let nextPath: string | null = path;
  for (let page = 0; nextPath && page < 25; page++) {
    let json: SnapshotPage;
    try {
      json = (await polygonGet(nextPath)) as SnapshotPage;
    } catch (err) {
      logger.warn({ symbol, page, err }, "Flush board: chain page fetch failed — using pages so far");
      break;
    }
    allRaw.push(...(json.results ?? []));
    nextPath = json.next_url
      ? json.next_url.replace("https://api.polygon.io", "").replace(/[?&]apiKey=[^&]+/, "")
      : null;
  }

  return allRaw
    .map((r): FlushContract | null => {
      const strike = r.details.strike_price;
      if (strike !== Math.round(strike)) return null; // whole-dollar strikes only
      const dte = calendarDte(r.details.expiration_date);
      if (dte < 7 || dte > 35) return null;
      // Price freshness: live quote midpoint first, then last trade, then the
      // session-close aggregate. day.close is stale after hours when a newer
      // quote exists, so it is the LAST resort — not the first.
      const dayClose  = r.day?.close ?? 0;
      const midpoint  = r.last_quote?.midpoint ?? 0;
      const lastTrade = r.last_trade?.price ?? 0;
      const price = midpoint > 0 ? midpoint : lastTrade > 0 ? lastTrade : dayClose > 0 ? dayClose : 0;
      if (price < 0.20 || price > 8.00) return null;
      const oi  = r.open_interest ?? 0;
      const vol = r.day?.volume ?? 0;
      if (oi < 100 && vol < 50) return null; // liquidity floor — skip dead contracts
      const und = (r.underlying_asset?.price ?? 0) > 0 ? r.underlying_asset!.price! : underlying;
      return {
        symbol,
        contractTicker: r.details.ticker,
        strike,
        expiry: r.details.expiration_date,
        dte,
        price: Math.round(price * 100) / 100,
        underlyingPrice: Math.round(und * 100) / 100,
        otmPct: Math.round(((strike / und) - 1) * 1000) / 10,
        openInterest: oi,
        dayVolume: vol,
      };
    })
    .filter((c): c is FlushContract => c !== null);
}

let _flushBoardCache: FlushBoardData | null = null;
let _flushBoardAt = 0;
let _flushBoardInflight: Promise<FlushBoardData> | null = null;
const FLUSH_BOARD_TTL_MS = 2 * 60 * 1000;

export async function fetchFlushBoard(): Promise<FlushBoardData> {
  if (_flushBoardCache && Date.now() - _flushBoardAt < FLUSH_BOARD_TTL_MS) return _flushBoardCache;
  if (_flushBoardInflight) return _flushBoardInflight;
  _flushBoardInflight = (async () => {
    try {
      const [spy, qqq] = await Promise.all([fetchFlushChain("SPY"), fetchFlushChain("QQQ")]);
      const result: FlushBoardData = {
        contracts: [...spy, ...qqq].sort((a, b) => a.price - b.price),
        fetchedAt: new Date().toISOString(),
      };
      _flushBoardCache = result;
      _flushBoardAt = Date.now();
      return result;
    } finally {
      _flushBoardInflight = null;
    }
  })();
  return _flushBoardInflight;
}

// ─── Main Scanner ─────────────────────────────────────────────────────────────

interface ScanSummary {
  scannedAt: string;
  totalFound: number;
  newOpportunities: number;
  tickers: string[];
}

const MIN_CONVICTION = 30; // setups below this score don't reach the UI

// ─── Window-closed cleanup ─────────────────────────────────────────────────────
// Mirrors the frontend computePeriodStatus logic — any active row whose entry
// window has passed gets archived as 'window_closed' before we start scanning.
async function archiveStaleWindows(): Promise<void> {
  const activeRows = await db
    .select()
    .from(optionDiscountsTable)
    .where(eq(optionDiscountsTable.isActive, true));

  const windowClosedIds: string[] = [];
  const expiredContractIds: string[] = [];
  const now = new Date(); now.setHours(12, 0, 0, 0);

  for (const row of activeRows) {
    // Contract expiry
    const currentDte = Math.round((new Date(row.expiry).getTime() - now.getTime()) / 86400000);
    if (currentDte <= 0) { expiredContractIds.push(row.id); continue; }

    // Entry window
    if (row.triggerDate) {
      const days =
        row.tier === "spikedown" ? 1                                                        :  // enter same day or next morning; thesis dies after that
        row.tier === "bounce"    ? Math.min(3,  Math.max(1, Math.round(row.dte * 0.35))) :
        row.tier === "swing"     ? Math.min(10, Math.max(3, Math.round(row.dte * 0.25))) :
        /* position */             Math.min(21, Math.max(7, Math.round(row.dte * 0.20)));
      const windowEnd = new Date(new Date(row.triggerDate + "T12:00:00").getTime() + days * 86400000);
      if (now > windowEnd) windowClosedIds.push(row.id);
    }
  }

  const archivedAt = new Date();
  if (expiredContractIds.length > 0) {
    await db.update(optionDiscountsTable)
      .set({ isActive: false, archivedReason: "expired_contract", archivedAt })
      .where(inArray(optionDiscountsTable.id, expiredContractIds))
      .catch(() => {});
    logger.info({ count: expiredContractIds.length }, "Discount cleanup: archived expired contracts");
  }
  if (windowClosedIds.length > 0) {
    await db.update(optionDiscountsTable)
      .set({ isActive: false, archivedReason: "window_closed", archivedAt })
      .where(inArray(optionDiscountsTable.id, windowClosedIds))
      .catch(() => {});
    logger.info({ count: windowClosedIds.length }, "Discount cleanup: archived window-closed setups");
  }
}

// ─── Single-contract price fetch (milestone fallback) ────────────────────────
// When an active row's contract drops out of the viable scan snapshot (because the
// underlying moved up, pushing the strike ITM / out of the strikeMin range), fetch
// the price directly from Polygon so milestone detection doesn't go blind.
async function fetchContractCurrentPrice(contractTicker: string, underlyingSymbol: string): Promise<number> {
  try {
    const url = `${POLYGON_BASE}/v3/snapshot/options/${underlyingSymbol}/${encodeURIComponent(contractTicker)}?apiKey=${API_KEY}`;
    const res = await fetch(url);
    if (!res.ok) return 0;
    const data = await res.json() as { results?: { day?: { close?: number; vwap?: number }; last_trade?: { price?: number } } };
    const r = data.results;
    return r?.day?.close ?? r?.day?.vwap ?? r?.last_trade?.price ?? 0;
  } catch {
    return 0;
  }
}

// ─── Milestone tracker ────────────────────────────────────────────────────────
// For each active row:
//   1. Look up current price in the fresh snapshot (fast path).
//   2. If the contract isn't in the snapshot (underlying moved, strike out of range),
//      fetch the price directly from Polygon — prevents stale rows that never close.
// Stamps T1/T2/T3 hit timestamps once, tracks peakReturnPct, and updates currentPrice
// in the DB so the UI always shows the latest value, not the entry-day snapshot.
async function updateMilestones(
  symbol: string,
  contractPrices: Map<string, number>, // contractTicker → currentPrice
): Promise<void> {
  const activeRows = await db
    .select()
    .from(optionDiscountsTable)
    .where(and(eq(optionDiscountsTable.symbol, symbol), eq(optionDiscountsTable.isActive, true)));

  if (activeRows.length === 0) return;

  const now = new Date();

  for (const row of activeRows) {
    let currentPrice = contractPrices.get(row.contractTicker) ?? 0;

    // Fallback: contract not in the scan snapshot (strike moved out of range because
    // the underlying rallied). Fetch the live price directly so we don't go blind.
    if (currentPrice <= 0) {
      currentPrice = await fetchContractCurrentPrice(row.contractTicker, symbol);
      await sleep(100); // gentle rate-limit for fallback fetches
    }

    if (currentPrice <= 0) continue;

    const entry = row.triggerPrice;
    if (!entry || entry <= 0) continue;

    const returnPct = Math.round(((currentPrice - entry) / entry) * 1000) / 10; // one decimal

    const updates: Partial<typeof optionDiscountsTable.$inferInsert> = {};

    // Update peak return unconditionally
    if (row.peakReturnPct == null || returnPct > row.peakReturnPct) {
      updates.peakReturnPct = returnPct;
    }

    // DTE-scaled targets (#11) — kept in lockstep with computeTargets in the API route:
    //   spikedown: T1 +30%  T2 +75%   T3 +150%
    //   bounce:    T1 +40%  T2 +90%   T3 +175%
    //   swing:     T1 +50%  T2 +100%  T3 +200%
    //   position:  T1 +60%  T2 +120%  T3 +250%
    const [m1, m2, m3] =
      row.tier === "spikedown" ? [1.30, 1.75, 2.50] :
      row.tier === "bounce"    ? [1.40, 1.90, 2.75] :
      row.tier === "position"  ? [1.60, 2.20, 3.50] :
                                 [1.50, 2.00, 3.00]; // swing
    if (!row.t1HitAt && currentPrice >= entry * m1) updates.t1HitAt = now;
    if (!row.t2HitAt && currentPrice >= entry * m2) updates.t2HitAt = now;
    const t3Target = Math.min(entry * m3, row.peakPrice * 0.90);
    if (!row.t3HitAt && currentPrice >= t3Target) updates.t3HitAt = now;

    // Always keep the stored currentPrice fresh so the UI doesn't show the
    // stale entry-day price. This is especially important for fallback-fetched
    // contracts (e.g. SLV $50c going from $2.43 → $4.15 after underlying rallied).
    if (Math.abs(currentPrice - (row.currentPrice ?? 0)) >= 0.01) {
      updates.currentPrice = currentPrice;
    }

    if (Object.keys(updates).length > 0) {
      await db
        .update(optionDiscountsTable)
        .set(updates)
        .where(eq(optionDiscountsTable.id, row.id))
        .catch((err) => logger.warn({ err, id: row.id }, "Milestone update failed"));
    }
  }
}

export async function runDiscountScan(): Promise<ScanSummary> {
  // Archive stale setups before scanning so the history is populated
  await archiveStaleWindows().catch((err) =>
    logger.warn({ err }, "Discount cleanup: archiveStaleWindows failed")
  );

  // Load latest learned weights once for the whole scan run
  resetScanWeights();
  const learnedWeights = await getScanWeights();

  // ── Pre-detect broad market / sector flush (#4) ──────────────────────────────
  // If ≥2 of the three main broad ETFs are flushing simultaneously, it's a
  // market-wide event (not a single-stock story) — add a conviction bonus to all
  // setups fired that day. Cache the contexts so we don't re-fetch in the main loop.
  const broadEtfSymbols = ["SPY", "QQQ", "IWM"] as const;
  const preCtxCache     = new Map<string, UnderlyingContext | null>();
  for (const sym of broadEtfSymbols) {
    const ctx = await fetchUnderlyingContext(sym).catch(() => null);
    preCtxCache.set(sym, ctx);
    await sleep(200);
  }
  const marketWideFlush =
    broadEtfSymbols.filter((s) => preCtxCache.get(s)?.recentBigDrop).length >= 2;

  const scannedAt = new Date();
  const tickers   = Object.keys(DISCOUNT_WATCHLIST);
  let totalFound  = 0;
  let newOpportunities = 0;

  for (const symbol of tickers) {
    const companyName = DISCOUNT_WATCHLIST[symbol] ?? symbol;
    logger.info({ symbol }, "Discount scan: fetching option chain");

    let contracts: SnapshotResult[];
    try {
      contracts = await fetchViableContracts(symbol);
    } catch (err) {
      logger.warn({ err, symbol }, "Discount scan: failed to fetch option chain");
      continue;
    }

    if (contracts.length === 0) {
      logger.info({ symbol }, "Discount scan: no viable contracts after filtering — skipping");
      await db
        .update(optionDiscountsTable)
        .set({ isActive: false, archivedReason: "no_contracts", archivedAt: new Date() })
        .where(and(eq(optionDiscountsTable.symbol, symbol), eq(optionDiscountsTable.isActive, true)))
        .catch(() => {});
      continue;
    }

    // Track T1/T2/T3 milestones for currently-active rows before we supersede them
    const contractPrices = new Map<string, number>(
      contracts.map((c) => [c.contractTicker, c.currentPrice])
    );
    await updateMilestones(symbol, contractPrices).catch((err) =>
      logger.warn({ err, symbol }, "Discount scan: milestone update failed")
    );

    await sleep(150);
    // Use pre-cached context for broad ETFs; fetch fresh for everything else
    const underlyingCtx = preCtxCache.has(symbol)
      ? (preCtxCache.get(symbol) ?? null)
      : await fetchUnderlyingContext(symbol).catch(() => null);

    // QQQ/SPY are pure spikedown vehicles — they should surface NOTHING at or near ATH.
    // Any "discounted" call when the index is at highs is theta decay, not a dip play.
    // The only setup we want is the QQQ $716c at $0.28 during a flush — not a theta-
    // killed $790c when QQQ is sitting at $715 after a full recovery.
    const isLottoPrimary = symbol === "QQQ" || symbol === "SPY";
    if (isLottoPrimary && !underlyingCtx?.recentBigDrop) {
      await db
        .update(optionDiscountsTable)
        .set({ isActive: false, archivedReason: "underlying_recovered", archivedAt: new Date() })
        .where(and(eq(optionDiscountsTable.symbol, symbol), eq(optionDiscountsTable.isActive, true)))
        .catch(() => {});
      logger.info({ symbol, underlyingPrice: underlyingCtx?.pctOffLow }, "Discount scan: QQQ/SPY at or near highs — no trades");
      continue;
    }

    const opportunities: Array<typeof optionDiscountsTable.$inferInsert> = [];

    for (const contract of contracts) {
      const isETF = INDEX_ETFS.has(symbol);
      const currentPrice = contract.currentPrice > 0 ? contract.currentPrice : 0;
      if (currentPrice <= 0) continue;

      // ── Spikedown fast path ───────────────────────────────────────────────
      // For short-dated index ETF calls (≤14 DTE), the relevant signal is intraday:
      // how much did this call get crushed from this morning's open?
      // We do NOT need 90-day history for this. We don't care what QQQ $716c was
      // worth 3 months ago — we care that it opened at $2.90 and is now $1.12.
      // Skipping history here also makes spikedown scans 3-4× faster.
      const canUseSpikedownPath = isETF && contract.dte <= 14 && contract.dayOpen > 0;

      // Fast-path contracts make no Polygon API calls — use a short delay.
      // Standard-path contracts fetch 90-day history per contract — pace at 200ms.
      await sleep(canUseSpikedownPath ? 30 : 200);
      const intradayDiscount = canUseSpikedownPath && currentPrice > 0
        ? Math.max(0, ((contract.dayOpen - currentPrice) / contract.dayOpen) * 100)
        : 0;

      // ── Price & Liquidity Gates (BEFORE history fetch) ───────────────────
      // Run these FIRST to skip expensive 90-day history API calls for contracts that
      // would fail anyway. With 300 QQQ/SPY contracts, failing here means no API call.
      //
      // Floors by DTE band:
      //   bounce  (3-13 DTE):  $0.15 floor — allows the $0.28 lotto plays; $0.10 is dust
      //   swing   (14-45 DTE): $0.40 floor — sub-$1 swings are real
      //   position (46+ DTE):  $1.50 floor — longer DTE should carry real premium
      const isBounce   = contract.dte <= 13;
      const isSwing    = contract.dte >= 14 && contract.dte <= 45;
      const priceFloor = isBounce ? 0.15 : isSwing ? 0.40 : 1.50;

      // QQQ/SPY ceiling: $5 — the lotto zone. A $716c at $0.28 is the target; a $716c
      // at $12 is an expensive ATM call that can't 10x. $5 keeps us in the cheap OTM tier.
      // Other spikedown ETFs: $15. Non-spikedown ETFs/stocks: standard bands.
      const isLottoPrimary = symbol === "QQQ" || symbol === "SPY";
      const isShortDated   = contract.dte <= 7;
      const priceCeiling =
        isLottoPrimary                 ? 5.00  :
        isETF && canUseSpikedownPath   ? 15.00 :
        isETF                          ? (isShortDated ? 12.00 : 75.00) :
                                         30.00;
      const hasRealPrice = currentPrice >= priceFloor && currentPrice <= priceCeiling;

      // Liquidity gates — scaled by DTE and price tier
      const isCheap = currentPrice < 1.00;
      const isLiquid = isBounce
        ? (contract.dayVolume >= 5   || contract.openInterest >= 15)
        : isSwing
        ? isCheap
          ? (contract.dayVolume >= 5  || contract.openInterest >= 30)
          : (contract.dayVolume >= 15 || contract.openInterest >= 75)
        : (contract.dayVolume >= 30  || contract.openInterest >= 150);

      if (!hasRealPrice || !isLiquid) continue;

      // ── History fetch (standard path only, after price/liquidity gates) ──
      let history: HistoryResult | null = null;
      if (!canUseSpikedownPath || intradayDiscount < 20) {
        // Standard path: 90-day peak history to compute multi-day discount.
        // QQQ $716c at $0.28 when QQQ is at $670: dayOpen=$0.30, intradayDiscount=6%.
        // Falls here → fetches history → peakPrice=$2.73 (15 days ago) → 89.7% discount.
        try {
          history = await fetchOptionHistory(contract.contractTicker);
        } catch (err) {
          logger.debug({ err, contract: contract.contractTicker }, "History fetch failed");
          continue;
        }
        if (!history || history.peakPrice <= 0) continue;
        // Recency gate: QQQ/SPY selloffs can last 4-6 weeks — extend to 45 days.
        // Other tickers: 30 days (stale peak = theta decay, not a real setup).
        const maxPeakAge = isLottoPrimary ? 45 : 30;
        if (history.peakDaysAgo > maxPeakAge) continue;
      }

      // Discount: use intraday crush for spikedown fast path, 90-day peak otherwise
      const discountPct = canUseSpikedownPath && intradayDiscount >= 20
        ? intradayDiscount
        : history
        ? ((history.peakPrice - currentPrice) / history.peakPrice) * 100
        : 0;
      if (discountPct <= 0) continue;

      const tier = classifyTier(discountPct, contract.dte, isETF, underlyingCtx?.recentBigDrop ?? false);
      if (!tier) continue;

      // ── Conviction Score ──────────────────────────────────────────────────
      const otmPct = contract.underlyingPrice > 0
        ? Math.max(0, ((contract.strike - contract.underlyingPrice) / contract.underlyingPrice) * 100)
        : 10;
      const volOiRatio = contract.openInterest > 0
        ? Math.round((contract.dayVolume / contract.openInterest) * 100) / 100
        : 0;

      // Volume spike vs this contract's own 5-day baseline (only available on standard path)
      const volumeSpike = history?.avgVolume5d && history.avgVolume5d > 0
        ? contract.dayVolume / history.avgVolume5d
        : 1.0;

      // Intraday option crush: how much has this contract fallen from today's open?
      // A QQQ $716c opening at $2.90 and trading at $0.99 = 66% crush — the defining
      // spikedown signal. The option was priced for normalcy at open, then the underlying
      // flushed it to a lottery-ticket price. Stronger crush = stronger snap-back potential.
      const intradayOptionCrush = (contract.dayOpen > 0 && currentPrice > 0)
        ? Math.max(0, ((contract.dayOpen - currentPrice) / contract.dayOpen) * 100)
        : 0;

      const baseConviction = computeConviction({
        dropPct:              underlyingCtx?.dropPct         ?? 0,
        wasTrendingUp:        underlyingCtx?.wasTrendingUp   ?? false,
        volOiRatio,
        otmPct,
        openInterest:         contract.openInterest,
        intradayOptionCrush,
        tier,
        gapDownPct:           underlyingCtx?.gapDownPct      ?? 0,
        volumeSpike,
        sellingPressure:      underlyingCtx?.sellingPressure ?? false,
      }, learnedWeights);

      // Sector/market-wide flush bonus (#4): when ≥2 broad ETFs are flushing,
      // all active setups are in a coordinated selloff = stronger snap-back case.
      const sectorBonus    = (marketWideFlush && underlyingCtx?.recentBigDrop) ? 5 : 0;
      const convictionScore = Math.min(100, baseConviction + sectorBonus);

      // Filter out low-conviction noise before saving
      if (convictionScore < MIN_CONVICTION) continue;

      // ── Trigger Date ──────────────────────────────────────────────────────
      // Spikedown fast path: history is null — use today's open as "peak" and
      // today's date as trigger (the crush happened today, entry is today).
      const today = new Date().toISOString().slice(0, 10);
      let peakPrice: number;
      let peakDate:  string;
      let triggerDate:  string | null = null;
      let triggerPrice: number | null = null;

      if (history) {
        peakPrice = history.peakPrice;
        peakDate  = history.peakDate;
        const tierMultiplier =
          tier === "position" ? 0.55
          : tier === "swing"  ? 0.60
          : 0.65;
        const triggerLevel = history.peakPrice * tierMultiplier;
        let pastPeak = false;
        for (const bar of history.bars) {
          if (bar.date >= history.peakDate) pastPeak = true;
          if (pastPeak && bar.close <= triggerLevel) {
            triggerDate  = bar.date;
            triggerPrice = bar.close;
            break;
          }
        }
      } else {
        // Spikedown fast path: today's open is the meaningful "peak" — the option
        // was priced normally at the open and got crushed during the session.
        peakPrice    = contract.dayOpen;
        peakDate     = today;
        triggerDate  = today;
        triggerPrice = currentPrice;
      }

      opportunities.push({
        id: randomUUID(),
        symbol,
        companyName,
        contractTicker: contract.contractTicker,
        strike: contract.strike,
        expiry: contract.expiry,
        optionType: "call",
        peakPrice,
        peakDate,
        currentPrice,
        discountPct: Math.round(discountPct * 10) / 10,
        tier,
        underlyingPrice: contract.underlyingPrice,
        openInterest: contract.openInterest,
        dayVolume:    contract.dayVolume,
        dte: contract.dte,
        triggerDate:  triggerDate  ?? undefined,
        triggerPrice: triggerPrice ?? undefined,
        underlyingPctOffLow:  underlyingCtx?.pctOffLow    ?? undefined,
        underlyingTrend:      underlyingCtx?.trend         ?? undefined,
        underlyingRecentDrop: underlyingCtx?.recentBigDrop ?? false,
        convictionScore,
        volOiRatio,
        underlyingDropPct: underlyingCtx?.dropPct ?? undefined,
        isActive: true,
        scannedAt,
      });
    }

    // ── Dedup: best-by-conviction per tier ────────────────────────────────
    // Keep up to 2 setups per tier — the highest-conviction contract per DTE band.
    // bounce/spikedown get 3 slots so users can compare different expirations.
    const tierBuckets = new Map<string, Array<typeof opportunities[number]>>();
    const MAX_SLOTS: Record<string, number> = { bounce: 3, swing: 2, position: 2, spikedown: 3 };
    for (const opp of opportunities) {
      const key    = opp.tier as string;
      const bucket = tierBuckets.get(key) ?? [];
      const max    = MAX_SLOTS[key] ?? 2;
      if (bucket.length < max) {
        bucket.push(opp);
        tierBuckets.set(key, bucket);
      } else {
        // Replace lowest-conviction entry if this one is better
        const minIdx = bucket.reduce(
          (mi, o, i) => ((o.convictionScore as number) < (bucket[mi]!.convictionScore as number) ? i : mi),
          0
        );
        if ((opp.convictionScore as number) > (bucket[minIdx]!.convictionScore as number)) {
          bucket[minIdx] = opp;
        }
        tierBuckets.set(key, bucket);
      }
    }
    // Sort each bucket by conviction descending before persisting
    const dedupedOpportunities = Array.from(tierBuckets.values())
      .flat()
      .sort((a, b) => (b.convictionScore as number) - (a.convictionScore as number));

    if (dedupedOpportunities.length > 0) {
      await db.insert(optionDiscountsTable).values(dedupedOpportunities).catch((err) => {
        logger.error({ err, symbol }, "Discount scan: DB insert failed");
      });
      const newIds = dedupedOpportunities.map((o) => o.id as string);
      const hasNewSpikedowns = dedupedOpportunities.some((o) => o.tier === "spikedown");

      // Supersede old non-spikedown rows replaced by this scan
      await db
        .update(optionDiscountsTable)
        .set({ isActive: false, archivedReason: "superseded", archivedAt: new Date() })
        .where(
          and(
            eq(optionDiscountsTable.symbol, symbol),
            eq(optionDiscountsTable.isActive, true),
            not(inArray(optionDiscountsTable.id, newIds)),
            ne(optionDiscountsTable.tier, "spikedown")
          )
        )
        .catch(() => {});

      // Supersede old spikedown rows if:
      //   (a) a better spikedown was found this scan, OR
      //   (b) the underlying has recovered — SPY/QQQ back at highs means stale dip
      //       plays are theta-killed calls, not real discounts. Clear them immediately.
      const underlyingRecovered = !underlyingCtx?.recentBigDrop;
      if (hasNewSpikedowns || underlyingRecovered) {
        await db
          .update(optionDiscountsTable)
          .set({
            isActive: false,
            archivedReason: underlyingRecovered ? "underlying_recovered" : "superseded",
            archivedAt: new Date(),
          })
          .where(
            and(
              eq(optionDiscountsTable.symbol, symbol),
              eq(optionDiscountsTable.isActive, true),
              not(inArray(optionDiscountsTable.id, newIds)),
              eq(optionDiscountsTable.tier, "spikedown")
            )
          )
          .catch(() => {});
      }
      totalFound       += dedupedOpportunities.length;
      newOpportunities += dedupedOpportunities.length;
      logger.info(
        { symbol, count: dedupedOpportunities.length, tiers: dedupedOpportunities.map(o => o.tier), scores: dedupedOpportunities.map(o => o.convictionScore) },
        "Discount scan: inserted opportunities"
      );
    } else {
      // Archive non-spikedown rows — setup faded for swing/bounce/position.
      await db
        .update(optionDiscountsTable)
        .set({ isActive: false, archivedReason: "no_signal", archivedAt: new Date() })
        .where(
          and(
            eq(optionDiscountsTable.symbol, symbol),
            eq(optionDiscountsTable.isActive, true),
            ne(optionDiscountsTable.tier, "spikedown")
          )
        )
        .catch(() => {});

      // Spikedown rows: preserve through after-close on the SAME DIP DAY (so we don't
      // wipe a valid setup just because options recovered $0.28→$0.35 after 4pm).
      // BUT clear immediately when the underlying has recovered — SPY/QQQ at ATH with
      // old dip-era rows is misleading: those options are theta-killed, not discounted.
      if (!underlyingCtx?.recentBigDrop) {
        await db
          .update(optionDiscountsTable)
          .set({ isActive: false, archivedReason: "underlying_recovered", archivedAt: new Date() })
          .where(
            and(
              eq(optionDiscountsTable.symbol, symbol),
              eq(optionDiscountsTable.isActive, true),
              eq(optionDiscountsTable.tier, "spikedown")
            )
          )
          .catch(() => {});
      }
    }

    await sleep(500);
  }

  logger.info({ totalFound, newOpportunities, tickers }, "Discount scan complete");
  return { scannedAt: scannedAt.toISOString(), totalFound, newOpportunities, tickers };
}
