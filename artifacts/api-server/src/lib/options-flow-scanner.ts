/**
 * Unusual Options Flow Scanner
 *
 * Scans a broad universe of ~180 liquid US option tickers via Polygon's snapshot
 * endpoint and surfaces contracts where day.volume / open_interest exceeds a
 * configured threshold — the primary signal for unusual/institutional activity.
 *
 * Data level: ~15-min delayed (Polygon Developer plan).
 * Scan results are cached server-side for 5 minutes.
 */

import { logger } from "./logger";
import { fetchTrades, type FetchTradesResult } from "./trades-client";
import { sweepAnalysis, type BurstSummary, type PrintStats } from "./sweep-analysis";
import { recordConditionCodes } from "./condition-telemetry";
import { getEtDate, getEtDateMinus } from "./et-date";
import { db, tickerPricesTable, tickerPriceSuspectEventsTable } from "@workspace/db";
import { inArray, sql } from "drizzle-orm";

export type { BurstSummary, PrintStats };

const POLYGON_BASE = "https://api.polygon.io";
const API_KEY = process.env.POLYGON_API_KEY ?? "";

// ---------------------------------------------------------------------------
// Ticker Universe (~180 most liquid optionable US tickers + ETFs)
// Covers the vast majority of real US options volume.
// ---------------------------------------------------------------------------

// Single-name equities only. ETFs, ETPs, index products, and leveraged/inverse
// funds are permanently excluded — see EXCLUDED_INSTRUMENTS below for the guard.
// Locked product decision: this scanner surfaces institutional bets on companies.
// ETF/index flow is dominated by allocation, hedging, and structured-product
// mechanics — exactly the flow the v2 score is designed not to rank.
export const FLOW_UNIVERSE: string[] = [
  // ── Mega-cap Tech ─────────────────────────────────────────────────────
  "AAPL", "MSFT", "GOOGL", "META", "AMZN", "NVDA", "TSLA",
  "NFLX", "ADBE", "CRM", "ORCL", "IBM",

  // ── Semiconductors ────────────────────────────────────────────────────
  "AMD", "INTC", "QCOM", "AVGO", "TXN", "MU", "SMCI",
  "AMAT", "LRCX", "KLAC", "MRVL", "ON", "ARM",

  // ── Financials ────────────────────────────────────────────────────────
  "JPM", "BAC", "GS", "MS", "C", "WFC", "AXP",
  "V", "MA", "PYPL", "SQ",
  "SCHW", "COF", "BX", "KKR",

  // ── Healthcare / Pharma ───────────────────────────────────────────────
  "LLY", "JNJ", "UNH", "PFE", "MRK", "ABBV", "BMY",
  "AMGN", "GILD", "MRNA", "BIIB", "REGN", "VRTX",
  "CVS", "CI",

  // ── Consumer / Retail ─────────────────────────────────────────────────
  "WMT", "TGT", "COST", "HD", "LOW",
  "MCD", "SBUX", "NKE", "DIS",
  "BABA", "JD", "PDD",

  // ── Energy ────────────────────────────────────────────────────────────
  "XOM", "CVX", "COP", "OXY", "SLB", "HAL",

  // ── High-Vol / Growth / Popular ───────────────────────────────────────
  "PLTR", "COIN", "MSTR", "HOOD",
  "SNOW", "DDOG", "CRWD", "ZM",
  "UBER", "LYFT", "SHOP", "ROKU",
  "RBLX", "RIVN", "SOFI", "AFRM", "UPST",
  "IONQ", "PATH", "AI",

  // ── China Tech ───────────────────────────────────────────────────────
  "NIO", "LI", "XPEV",

  // ── Meme / High-vol ──────────────────────────────────────────────────
  "GME", "AMC",

  // ── Other Large-cap ──────────────────────────────────────────────────
  "CSCO", "T", "VZ", "TMUS",
  "NEE", "PG", "KO", "PEP",
  "CAT", "DE", "GE", "BA", "RTX", "LMT",
  "SPOT", "APP",
];

// ---------------------------------------------------------------------------
// Excluded instruments guard
// ---------------------------------------------------------------------------
//
// Known ETF/ETP/index tickers that must never enter the scan universe.
// Applied at scan time so a future accidental addition fails loudly in logs
// rather than silently scanning ETF flow that the v2 score can't rank correctly.

const EXCLUDED_INSTRUMENTS = new Set<string>([
  // Broad index ETFs
  "SPY", "QQQ", "IWM", "DIA",
  // VIX / volatility ETPs
  "VXX", "UVXY",
  // Leveraged / inverse ETFs
  "TQQQ", "SQQQ", "SPXS", "SPXU", "SOXL", "SOXS",
  // SPDR sector ETFs (XL-series)
  "XLF", "XLK", "XLE", "XLV", "XLI", "XLY", "XLB", "XLC", "XLU", "XLP",
  // Commodity ETFs
  "GLD", "SLV", "USO",
  // Bond / credit ETFs
  "TLT", "HYG",
  // Global / thematic ETFs
  "EEM", "FXI", "KWEB", "ARKK", "ARKG",
  // Alphabet duplicate — GOOGL is the keep (more liquid options chain)
  "GOOG",
]);

/**
 * Returns true when a ticker is a known ETF, ETP, or index product excluded
 * from the scan universe. Logs a warning so accidental additions are caught
 * immediately rather than silently producing junk signals.
 */
export function isExcludedInstrument(symbol: string): boolean {
  const excluded = EXCLUDED_INSTRUMENTS.has(symbol.toUpperCase());
  if (excluded) {
    logger.warn({ symbol }, "options-flow: excluded instrument attempted — remove from FLOW_UNIVERSE");
  }
  return excluded;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FlowEntry {
  symbol: string;
  contractTicker: string;
  contractType: "call" | "put";
  strike: number;
  expiry: string;             // YYYY-MM-DD
  dte: number;
  otmPct: number | null;      // >0 = OTM, <0 = ITM
  underlyingPrice: number;
  dayVolume: number;
  openInterest: number;
  spikeRatio: number;         // dayVolume / openInterest
  lastPrice: number;          // day.close (~15-min delayed)
  timeValue: number;          // lastPrice − intrinsic value (per share). The actual directional bet.
  approxPremium: number;      // dayVolume × lastPrice × 100
  detectedAt: number;         // ms epoch — inferred peak-volume minute (fallback "Since" value)
  iv: number | null;
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  // ── Trades-derived fields (set by enrichWithTrades) ───────────────────
  sweepStartMs?: number;           // ms — today's dominant burst start (composition + timing)
  sinceSource?: "prints" | "inferred"; // whether sweepStartMs came from real prints
  dominantBurst?: BurstSummary;    // today's dominant burst summary
  printStats?: PrintStats;         // always from TODAY's prints (not the origin/peak day)
  conditionCodesSeen?: number[];
  printsTruncated?: boolean;       // true = today's prints hit page cap; stats are incomplete
  isRetailDistributed?: boolean;   // RETAIL_DISTRIBUTED — only set when prints are complete
  blockPrintDollars?: number;      // dollar value of single largest print (lots × price × 100)
  blockVolumeDollars?: number;     // sum of dollar value of ALL ≥100-lot prints on this contract (excl. cancel/corrections)
  originDayISO?: string;           // date of peak-volume day from 60-day lookback (when position was built)
  /** true = this contract's ticker hit the page cap on ≥1 scan side;
   *  chainOpenValue for this ticker is incomplete and must not be used for v2 relSize. */
  chainTruncated?: boolean;
  // ── Spread-detection fields (set by runSpreadNetting) ─────────────────
  /** blockVolumeDollars adjusted for spread netting. Long leg: unmatched + netPremium.
   *  Short leg: unmatched only. Undefined when no spread detected. */
  effectiveBlockVolumeDollars?: number;
  /** blockPrintDollars adjusted for spread netting (for the $100K institutional gate).
   *  Long leg: max(unmatchedMax, netPremium). Short leg: unmatchedMax only. */
  effectiveBlockPrintDollars?: number;
  /** True = this contract is the financing (sold) leg of a detected spread. */
  isSpreadShortLeg?: boolean;
  /** Spread structure info when this contract is part of a detected multi-leg structure. */
  spreadInfo?: import("./spread-detector").ContractSpreadInfo;
  /** True when ≥1 non-canceled print carries an exchange-confirmed ISO/SWEEP code. */
  sweepConfirmed?: boolean;
}

export interface FlowSummary {
  totalFlows: number;
  avgSpikeRatio: number;
  callPutRatio: number | null;
  callCount: number;
  putCount: number;
  scannedTickers: number;
  scannedAt: string;
  totalPremium: number;
}

/** Per-ticker chain coverage stats produced by the bi-directional ATM-anchored scan. */
export interface TickerCoverage {
  scannedCount: number;        // distinct contracts in the merged bi-directional set
  hitPageLimit: boolean;       // true = ≥1 side hit MAX_PAGES_PER_SIDE; chain view incomplete
  hitPageLimitAbove: boolean;  // hit cap on the above-ATM (ASC) pass
  hitPageLimitBelow: boolean;  // hit cap on the below-ATM (DESC) pass
  underlyingPrice: number;     // ATM anchor price used for the split
  /** Σ(OI × contractPrice × 100) across all scanned contracts for this ticker.
   *  Used as the denominator for v2 relSize. Incomplete when hitPageLimit=true. */
  chainOpenValue: number;
}

export interface FlowScanResult {
  flows: FlowEntry[];
  summary: FlowSummary;
  scannedAt: string;
  /** Bi-directional coverage stats per scanned ticker.
   *  Use to verify ATM-region coverage before trusting chainOpenValue in v2. */
  perTickerCoverage: Record<string, TickerCoverage>;
}

// ---------------------------------------------------------------------------
// Cache (5-minute TTL — data is 15-min delayed anyway)
// ---------------------------------------------------------------------------

interface CacheEntry {
  result: FlowScanResult;
  at: number;
}

let scanCache: CacheEntry | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

// ---------------------------------------------------------------------------
// Polygon fetch helpers
// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function polygonGet(url: string): Promise<unknown> {
  // Accept full URLs (for next_url pagination) or paths
  const fullUrl = url.startsWith("http")
    ? url.includes("apiKey=") ? url : `${url}${url.includes("?") ? "&" : "?"}apiKey=${API_KEY}`
    : `${POLYGON_BASE}${url}${url.includes("?") ? "&" : "?"}apiKey=${API_KEY}`;

  let attempt = 0;
  for (;;) {
    let res: Response;
    try {
      res = await fetch(fullUrl, { signal: AbortSignal.timeout(12_000) });
    } catch (err) {
      if (attempt >= 4) throw err;
      await sleep(500 * 2 ** attempt++);
      continue;
    }
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      const wait = res.status === 429 ? 10_000 : 500 * 2 ** attempt;
      await sleep(wait);
      attempt++;
      continue;
    }
    const text = await res.text();
    throw new Error(`Polygon ${res.status}: ${text.slice(0, 200)}`);
  }
}

// ---------------------------------------------------------------------------
// Per-ticker scan
// ---------------------------------------------------------------------------

interface PolygonOptionResult {
  details: {
    ticker: string;
    strike_price: number;
    expiration_date: string;
    contract_type: string;
  };
  greeks?: { delta?: number; gamma?: number; theta?: number };
  implied_volatility?: number;
  day?: { close?: number; vwap?: number; volume?: number; last_updated?: number }; // last_updated = nanoseconds epoch
  last_trade?: { sip_timestamp?: number; exchange?: number };  // sip_timestamp = nanoseconds since epoch
  open_interest?: number;
  underlying_asset?: { price?: number };
}

// Base max pages per SIDE in the bi-directional ATM-anchored scan.
// At 250 contracts/page × 3 pages × 2 sides = 1500 contracts max per ticker.
// Fetching both sides in parallel so wall-time is still ~3 pages worth.
const MAX_PAGES_PER_SIDE = 3;

// Adaptive page budget: tickers that hit the page limit on the PRIOR scan get
// a wider budget next scan. This ensures wide-chain names (NVDA, TSLA, AAPL…)
// get better chainOpenValue coverage without inflating cost for the ~86 narrow
// tickers that never hit the cap.
const WIDE_TICKER_MAX_PAGES = 5;

// Tracks which tickers hit the page limit on the most recent completed scan.
// Populated at the END of runFlowScan so the NEXT call benefits.
// Module-level: persists across getFlowScan cache hits (only updated when a
// fresh scan actually runs).
let _wideTickerSet = new Set<string>();

// ---------------------------------------------------------------------------
// Pre-fetch underlying prices for ATM anchoring (one batch call, not per-ticker)
// ---------------------------------------------------------------------------

interface StockSnapshot {
  ticker: string;
  day?: { c?: number };
  lastTrade?: { p?: number };
  prevDay?: { c?: number };
}

/**
 * Fetches current stock prices for a list of symbols in one Polygon call.
 * Uses the v2 multi-ticker snapshot endpoint — orders of magnitude cheaper
 * than one call per ticker.  Returns a Map<UPPER_SYMBOL, price>.
 *
 * Retry policy: after the batch pass, any symbol that returned no price gets
 * one individual retry with a short backoff. If it still fails the symbol is
 * excluded from this scan cycle (logged). Using a stale price for ATM anchoring
 * would silently skew the bi-directional split — exclusion is safer.
 */
// ── LKG validation constants ───────────────────────────────────────────────
/** 4 calendar days — covers long weekends. LKG older than this is ignored. */
const LKG_WINDOW_MS       = 4 * 24 * 60 * 60 * 1000;
/** Fractional deviation threshold that triggers a priceSuspect check. */
const PRICE_SUSPECT_DELTA = 0.15;

/** Which Polygon field supplied the price — tracks fallback tier for observability. */
type PriceTier = "lastTrade" | "dayClose" | "prevDayClose";

interface PriceFetch {
  price:    number;
  tier:     PriceTier;
  /** true when sourced from prevDay.c — lowest-confidence fallback. */
  degraded: boolean;
}

/**
 * Resolves tier + price from a single StockSnapshot.
 * Explicit null when no usable price is present.
 */
function resolvePriceFetch(t: StockSnapshot): PriceFetch | null {
  if (t.lastTrade?.p && t.lastTrade.p > 0)
    return { price: t.lastTrade.p, tier: "lastTrade",    degraded: false };
  if (t.day?.c && t.day.c > 0)
    return { price: t.day.c,       tier: "dayClose",     degraded: false };
  if (t.prevDay?.c && t.prevDay.c > 0)
    return { price: t.prevDay.c,   tier: "prevDayClose", degraded: true  };
  return null;
}

/**
 * Raw price fetch — resolves each symbol's price and records which tier
 * supplied it. Includes the existing missing-ticker retry pass.
 * Does NOT validate against LKG — see fetchUnderlyingPrices for that.
 */
async function fetchRawUnderlyingPrices(
  symbols: string[],
): Promise<Map<string, PriceFetch>> {
  const priceMap = new Map<string, PriceFetch>();
  const CHUNK = 100;

  for (let i = 0; i < symbols.length; i += CHUNK) {
    const chunk = symbols.slice(i, i + CHUNK);
    try {
      const path =
        `/v2/snapshot/locale/us/markets/stocks/tickers` +
        `?tickers=${chunk.map(encodeURIComponent).join(",")}`;
      const json = (await polygonGet(path)) as { tickers?: StockSnapshot[] };
      for (const t of json.tickers ?? []) {
        const pf = resolvePriceFetch(t);
        if (pf) priceMap.set(t.ticker.toUpperCase(), pf);
      }
    } catch (err) {
      logger.warn({ err }, "options-flow: stock price pre-fetch chunk failed — affected tickers get unidirectional fallback");
    }
    if (i + CHUNK < symbols.length) await sleep(BATCH_DELAY_MS);
  }

  // Single retry for any symbol that returned no price
  const missing = symbols.filter((s) => !priceMap.has(s.toUpperCase()));
  if (missing.length > 0) {
    logger.info({ missing }, "options-flow: retrying price fetch for missing tickers");
    await sleep(500);
    for (const sym of missing) {
      try {
        const path =
          `/v2/snapshot/locale/us/markets/stocks/tickers` +
          `?tickers=${encodeURIComponent(sym)}`;
        const json = (await polygonGet(path)) as { tickers?: StockSnapshot[] };
        const t   = (json.tickers ?? [])[0];
        const pf  = t ? resolvePriceFetch(t) : null;
        if (pf) {
          priceMap.set(sym.toUpperCase(), pf);
          logger.info({ sym, price: pf.price, tier: pf.tier }, "options-flow: retry price fetch succeeded");
        } else {
          logger.warn({ sym }, "options-flow: retry price fetch returned no price — ticker excluded this cycle (no stale anchor)");
        }
      } catch (err) {
        logger.warn({ err, sym }, "options-flow: retry price fetch failed — ticker excluded this cycle");
      }
    }
  }

  return priceMap;
}

/**
 * Single-ticker Polygon fetch used for the LKG suspect retry.
 * Short backoff + 300 ms sleep to avoid double-hammering on the same cycle.
 */
async function fetchSingleTickerRetry(sym: string): Promise<PriceFetch | null> {
  try {
    await sleep(300);
    const path = `/v2/snapshot/locale/us/markets/stocks/tickers?tickers=${encodeURIComponent(sym)}`;
    const json = (await polygonGet(path)) as { tickers?: StockSnapshot[] };
    const t    = (json.tickers ?? [])[0];
    return t ? resolvePriceFetch(t) : null;
  } catch {
    return null;
  }
}

/** Append a priceSuspect event to the DB (fire-and-forget; failures are silent). */
async function recordPriceSuspectEvent(
  symbol:       string,
  fetchedPrice: number,
  lkgPrice:     number,
  deviation:    number,  // fractional, e.g. 0.23 for 23 %
  tier:         PriceTier,
  retryPrice:   number | null,
  outcome:      "excluded" | "retry_accepted",
): Promise<void> {
  await db.insert(tickerPriceSuspectEventsTable).values({
    symbol,
    fetchedPrice,
    lkgPrice,
    deviationPct: Math.round(deviation * 100),
    tier,
    retryPrice:   retryPrice ?? undefined,
    outcome,
  });
}

/**
 * Full price resolution with last-known-good (LKG) validation.
 *
 * Steps:
 *  1. Raw fetch — resolves price + tier for each symbol.
 *  2. Load LKG from DB for all symbols in one query.
 *  3. For each symbol where LKG is < LKG_WINDOW_MS old:
 *       • Deviation > PRICE_SUSPECT_DELTA  →  priceSuspect.
 *       • Retry once (fetchSingleTickerRetry).
 *       • If retry resolves (≤ threshold): accept retry price.
 *       • If still deviant after retry: EXCLUDE ticker this cycle,
 *         log WARN with both prices, record event in DB.
 *  4. Degrade log — prevDay.c-sourced prices are always warned regardless of LKG.
 *  5. Upsert LKG for every accepted ticker (excluded tickers are NOT updated,
 *     so the stale LKG persists to catch the same bad price if it recurs).
 */
async function fetchUnderlyingPrices(
  symbols: string[],
): Promise<Map<string, number>> {
  // ── Step 1: raw fetch ────────────────────────────────────────────────────
  const rawPrices = await fetchRawUnderlyingPrices(symbols);

  // ── Step 2: load LKG for all symbols in one query ────────────────────────
  const upperSymbols = symbols.map((s) => s.toUpperCase());
  let lkgRows: (typeof tickerPricesTable.$inferSelect)[] = [];
  try {
    lkgRows = await db
      .select()
      .from(tickerPricesTable)
      .where(inArray(tickerPricesTable.symbol, upperSymbols));
  } catch (err) {
    logger.warn({ err }, "options-flow: LKG load failed — proceeding without LKG validation this cycle");
  }
  const lkgMap = new Map(lkgRows.map((r) => [r.symbol, r]));

  const now = Date.now();
  const validatedPrices = new Map<string, number>();
  const lkgUpserts: (typeof tickerPricesTable.$inferInsert)[] = [];

  // ── Step 3 + 4: validate each fetched price ───────────────────────────────
  for (const [sym, { price, tier, degraded }] of rawPrices) {
    // Step 4 — always log degraded fetches so recurrence is visible
    if (degraded) {
      logger.warn(
        { sym, price, tier: "prevDayClose" },
        "options-flow: underlying price sourced from prevDay.c — degraded fallback; monitor for recurrence"
      );
    }

    const lkg    = lkgMap.get(sym);
    const lkgAge = lkg ? now - new Date(lkg.recordedAt).getTime() : Infinity;

    // Step 3 — LKG deviation check (only when LKG is fresh enough)
    if (lkg && lkgAge < LKG_WINDOW_MS) {
      const deviation = Math.abs(price - lkg.price) / lkg.price;

      if (deviation > PRICE_SUSPECT_DELTA) {
        logger.warn(
          {
            sym, fetchedPrice: price, lkgPrice: lkg.price,
            deviationPct: Math.round(deviation * 100),
            tier, lkgAgeHours: Math.round(lkgAge / 3_600_000),
          },
          "options-flow: LKG check — price suspect, retrying before accepting"
        );

        const retry          = await fetchSingleTickerRetry(sym);
        const retryDeviation = retry
          ? Math.abs(retry.price - lkg.price) / lkg.price
          : Infinity;

        if (retry && retryDeviation <= PRICE_SUSPECT_DELTA) {
          // Retry resolved the discrepancy — accept retry price
          logger.info(
            { sym, originalPrice: price, retryPrice: retry.price, lkgPrice: lkg.price },
            "options-flow: LKG check — retry resolved suspect price, accepting"
          );
          validatedPrices.set(sym, retry.price);
          lkgUpserts.push({ symbol: sym, price: retry.price, tier: retry.tier, degraded: retry.degraded });
          recordPriceSuspectEvent(sym, price, lkg.price, deviation, tier, retry.price, "retry_accepted").catch(() => undefined);
        } else {
          // Still deviant — exclude this ticker for the cycle
          logger.warn(
            {
              sym, fetchedPrice: price, retryPrice: retry?.price ?? null,
              lkgPrice: lkg.price, deviationPct: Math.round(deviation * 100),
            },
            "options-flow: LKG check — price still suspect after retry, EXCLUDING ticker this cycle"
          );
          // Do NOT add to validatedPrices or lkgUpserts — stale LKG persists
          recordPriceSuspectEvent(sym, price, lkg.price, deviation, tier, retry?.price ?? null, "excluded").catch(() => undefined);
        }
        continue;
      }
    }

    // Price passes — accept and queue LKG upsert
    validatedPrices.set(sym, price);
    lkgUpserts.push({ symbol: sym, price, tier, degraded });
  }

  // ── Step 5: batch-upsert LKG for all accepted tickers ────────────────────
  if (lkgUpserts.length > 0) {
    try {
      for (let i = 0; i < lkgUpserts.length; i += 100) {
        await db
          .insert(tickerPricesTable)
          .values(lkgUpserts.slice(i, i + 100))
          .onConflictDoUpdate({
            target: tickerPricesTable.symbol,
            set: {
              price:      sql`excluded.price`,
              tier:       sql`excluded.tier`,
              degraded:   sql`excluded.degraded`,
              recordedAt: sql`now()`,
            },
          });
      }
    } catch (err) {
      logger.warn({ err }, "options-flow: LKG upsert failed — prices accepted but LKG not persisted this cycle");
    }
  }

  logger.info(
    {
      fetched:   rawPrices.size,
      validated: validatedPrices.size,
      excluded:  rawPrices.size - validatedPrices.size,
      degraded:  [...rawPrices.values()].filter((f) => f.degraded).length,
    },
    "options-flow: LKG price validation complete"
  );

  return validatedPrices;
}

// ---------------------------------------------------------------------------
// Directional options page fetch — one side of the ATM-anchored split
// ---------------------------------------------------------------------------

async function fetchDirectionPages(
  symbol: string,
  todayISO: string,
  maxDteISO: string,
  strikeAnchor: number,
  direction: "above" | "below",
  maxPages: number = MAX_PAGES_PER_SIDE,
): Promise<{ results: PolygonOptionResult[]; hitPageLimit: boolean }> {
  const strikeParam =
    direction === "above"
      ? `strike_price.gte=${strikeAnchor}`
      : `strike_price.lte=${strikeAnchor}`;
  const order = direction === "above" ? "asc" : "desc";

  const firstPath =
    `/v3/snapshot/options/${encodeURIComponent(symbol)}` +
    `?expiration_date.gte=${todayISO}&expiration_date.lte=${maxDteISO}` +
    `&${strikeParam}&limit=250&order=${order}&sort=strike_price`;

  const results: PolygonOptionResult[] = [];
  let nextUrl: string | undefined = firstPath;
  let page = 0;

  while (nextUrl && page < maxPages) {
    const json = (await polygonGet(nextUrl)) as {
      results?: PolygonOptionResult[];
      next_url?: string;
    };
    page++;
    nextUrl = json.next_url;
    if (json.results?.length) results.push(...json.results);
    else break;
  }

  return { results, hitPageLimit: !!nextUrl && page >= maxPages };
}

// ---------------------------------------------------------------------------
// Contract result → FlowEntry (shared by both scan directions)
// ---------------------------------------------------------------------------

function resultToEntry(
  r: PolygonOptionResult,
  symbol: string,
  today: Date,
  scanNow: number,
  chainTruncated: boolean,
): FlowEntry | null {
  const dayVol = r.day?.volume ?? 0;
  const oi = r.open_interest ?? 0;

  // VWAP is the session average price — far more reliable than day.close
  // which can be a single stale print from hours ago. Fall back to close.
  const vwap      = r.day?.vwap  ?? 0;
  const close     = r.day?.close ?? 0;
  const refPrice  = vwap > 0 ? vwap : close;   // used for premium calc
  const lastPrice = close > 0 ? close : vwap;  // still report last trade

  const underlying = r.underlying_asset?.price ?? 0;

  // Hard quality floors — these are noise, not signal:
  //   • No volume today → nothing to detect
  //   • No tradeable price → can't compute premium
  //   • No underlying price → can't compute OTM%
  if (dayVol <= 0 || refPrice <= 0.01 || lastPrice <= 0.01 || underlying <= 0) return null;

  const strike = r.details.strike_price;
  const expiry = r.details.expiration_date;
  const contractType = r.details.contract_type === "put" ? "put" : "call";

  // DTE
  const expiryMs = new Date(expiry + "T00:00:00Z").getTime();
  const dte = Math.max(0, Math.round((expiryMs - today.getTime()) / 86_400_000));

  // Skip today's expiry — those are settlement/exercise transactions, not
  // new institutional positioning. Their OI is 0 by close-of-day and they
  // inflate both spike counts and premium totals with intrinsic-value noise.
  if (dte === 0) return null;

  // OTM%: positive = OTM (option needs to move further to be in-the-money),
  //        negative = ITM (already in the money).
  let otmPct: number | null = null;
  if (underlying > 0) {
    otmPct =
      contractType === "call"
        ? parseFloat((((strike - underlying) / underlying) * 100).toFixed(1))
        : parseFloat((((underlying - strike) / underlying) * 100).toFixed(1));
  }

  // ── Funnel-level moneyness guard ────────────────────────────────────────
  // |otmPct| > 60% is physically impossible for a valid near-term option in
  // our universe and signals a split-adjusted or non-standard contract.
  // Example: MU strike $957.5 while spot ~$155 = 518% OTM.
  // Exclude at this stage (before timeValue and premium) and log for audit.
  if (otmPct !== null && Math.abs(otmPct) > 60) {
    logger.warn(
      { symbol, contractTicker: r.details.ticker, strike, underlying, otmPct: otmPct.toFixed(1) },
      "options-flow: |otmPct|>60% excluded — likely split-adjusted or non-standard contract"
    );
    return null;
  }

  // ── Non-standard OCC ticker suffix guard ────────────────────────────────
  // Polygon uses tickers like O:MU1261219C00957500 (digit appended to symbol)
  // for adjusted/mini contracts. Standard OCC format after O:{SYMBOL} is
  // exactly 6-digit YYMMDD + C|P + 8-digit strike = 15 chars total.
  // Anything that deviates (extra chars, letters before the date) is excluded.
  {
    const ct = r.details.ticker;
    const expectedPrefix = `O:${symbol.toUpperCase()}`;
    if (ct.startsWith(expectedPrefix)) {
      const rest = ct.slice(expectedPrefix.length);
      if (!/^\d{6}[CP]\d{8}$/.test(rest)) {
        logger.warn(
          { symbol, contractTicker: ct, rest },
          "options-flow: non-standard ticker suffix excluded — likely adjusted contract"
        );
        return null;
      }
    }
  }

  // Time value = option price − intrinsic value.
  // Intrinsic: for calls = max(0, underlying − strike); for puts = max(0, strike − underlying).
  // Time value is the actual directional premium the buyer paid.
  // A contract trading at or near intrinsic has near-zero time value — it is
  // exercise/roll activity, not a new directional bet, so we skip it entirely.
  // NOTE: use refPrice (vwap-preferred), NOT lastPrice (day.close).
  // day.close can be a single stale print from hours earlier. The $0.05
  // drop gate is a hard keep/drop decision that must use the most reliable
  // price — the same vwap-preferred price used for premium calculation.
  const intrinsic =
    contractType === "call"
      ? Math.max(0, underlying - strike)
      : Math.max(0, strike - underlying);
  const timeValue = parseFloat(Math.max(0, refPrice - intrinsic).toFixed(2));

  // Skip contracts where the entire option price is intrinsic value.
  // These are deep ITM positions being closed, rolled, or exercised —
  // they carry no directional signal and inflate premium totals with
  // stock-equivalent notional. $0.05 floor gives a small buffer for
  // bid/ask spread noise at intrinsic.
  if (timeValue < 0.05) return null;

  // approxPremium uses VWAP (session average) so a single end-of-day print at
  // an extreme price doesn't distort the total. vol × vwap × 100 = notional.
  const approxPremium = Math.round(dayVol * refPrice * 100);

  return {
    symbol: symbol.toUpperCase(),
    contractTicker: r.details.ticker,
    contractType,
    strike,
    expiry,
    dte,
    otmPct,
    underlyingPrice: parseFloat(underlying.toFixed(2)),
    dayVolume: dayVol,
    openInterest: oi,
    // OI=0 = brand-new position opened today (no prior overnight OI to spike against).
    // We cap at 999 rather than Infinity so JSON serialises cleanly.
    // The frontend renders these as "NEW" rather than a spike ratio.
    spikeRatio: oi > 0 ? parseFloat((dayVol / oi).toFixed(2)) : 999,
    lastPrice: parseFloat(lastPrice.toFixed(2)),
    timeValue,
    approxPremium,
    // day.last_updated (nanoseconds) = timestamp of the last actual trade on this
    // contract in its most recent session.  This is a genuine trade timestamp, not
    // a data-refresh ticker — a contract that last traded yesterday correctly shows
    // yesterday.  Fall back to scan time (stamped in runFlowScan) if absent.
    detectedAt: r.day?.last_updated
      ? Math.round(r.day.last_updated / 1_000_000)
      : scanNow,
    iv:    r.implied_volatility != null && r.implied_volatility > 0 ? parseFloat(r.implied_volatility.toFixed(4)) : null,
    delta: r.greeks?.delta != null ? parseFloat(r.greeks.delta.toFixed(4))  : null,
    gamma: r.greeks?.gamma != null ? parseFloat(r.greeks.gamma.toFixed(6))  : null,
    theta: r.greeks?.theta != null ? parseFloat(r.greeks.theta.toFixed(4))  : null,
    chainTruncated: chainTruncated || undefined, // omit when false to keep JSON lean
  };
}

// ---------------------------------------------------------------------------
// Per-ticker scan — bi-directional ATM-anchored
// ---------------------------------------------------------------------------

/**
 * Scans one ticker's option chain using a bi-directional ATM-anchored fetch.
 *
 * Strategy:
 *   - "above" pass: strike_price.gte=underlyingPrice, order=asc  (OTM calls, ITM puts going up)
 *   - "below" pass: strike_price.lte=underlyingPrice, order=desc (OTM puts, ITM calls going down)
 *   Both sides run in parallel; results are merged and deduplicated on contractTicker.
 *
 * Why this fixes the coverage gap:
 *   The old single ASC pass fetched 750 contracts from the LOWEST strike up.
 *   For wide chains (SPY ~2 000 strikes) this filled all 3 pages with deep
 *   OTM puts / deep ITM calls and never reached the ATM region where real
 *   institutional flow concentrates. The bi-directional pass anchors at spot
 *   price and guarantees coverage of the active near-ATM region on both sides.
 *
 * Falls back to a single unidirectional ASC scan when underlyingPrice = 0
 * (stock price fetch failed for this ticker), preserving old behaviour.
 */
async function scanOneTicker(
  symbol: string,
  underlyingPrice: number,
  todayISO: string,
  maxDteISO: string,
  scanNow: number,
  maxPages: number = MAX_PAGES_PER_SIDE,
): Promise<{ entries: FlowEntry[]; coverage: TickerCoverage }> {
  const emptyCoverage: TickerCoverage = {
    scannedCount: 0,
    hitPageLimit: false,
    hitPageLimitAbove: false,
    hitPageLimitBelow: false,
    underlyingPrice,
    chainOpenValue: 0,
  };

  try {
    const today = new Date(todayISO + "T00:00:00Z");

    let rawResults: PolygonOptionResult[];
    let hitPageLimitAbove = false;
    let hitPageLimitBelow = false;

    if (underlyingPrice > 0) {
      // ── Bi-directional ATM-anchored scan ───────────────────────────────
      const [above, below] = await Promise.all([
        fetchDirectionPages(symbol, todayISO, maxDteISO, underlyingPrice, "above", maxPages),
        fetchDirectionPages(symbol, todayISO, maxDteISO, underlyingPrice, "below", maxPages),
      ]);
      hitPageLimitAbove = above.hitPageLimit;
      hitPageLimitBelow = below.hitPageLimit;

      // Merge and deduplicate — ATM strike itself may appear in both sides
      const seen = new Set<string>();
      rawResults = [];
      for (const r of [...above.results, ...below.results]) {
        const ct = r.details?.ticker;
        if (ct && !seen.has(ct)) {
          seen.add(ct);
          rawResults.push(r);
        }
      }
    } else {
      // ── Fallback: single ASC pass (no stock price available) ────────────
      // Preserves old behaviour for any ticker whose price fetch failed.
      const firstPath =
        `/v3/snapshot/options/${encodeURIComponent(symbol)}` +
        `?expiration_date.gte=${todayISO}&expiration_date.lte=${maxDteISO}` +
        `&limit=250&order=asc&sort=strike_price`;

      rawResults = [];
      let nextUrl: string | undefined = firstPath;
      let page = 0;
      while (nextUrl && page < maxPages * 2) { // allow same total as bi-dir
        const json = (await polygonGet(nextUrl)) as {
          results?: PolygonOptionResult[];
          next_url?: string;
        };
        page++;
        nextUrl = json.next_url;
        if (json.results?.length) rawResults.push(...json.results);
        else break;
      }
      hitPageLimitAbove = !!nextUrl && page >= maxPages * 2;
    }

    const hitPageLimit = hitPageLimitAbove || hitPageLimitBelow;

    // ── chainOpenValue: Σ(OI × contractPrice × 100) across ALL scanned contracts ──
    // Includes zero-volume contracts (OI > 0 but no trades today) — they hold
    // open interest that anchors the denominator for v2 relSize.
    // Uses VWAP-preferred price (same as FlowEntry); falls back to day.close.
    // Contracts with no price data contribute 0.
    let chainOpenValue = 0;
    for (const r of rawResults) {
      const oi = r.open_interest ?? 0;
      if (oi <= 0) continue;
      const vwap  = r.day?.vwap  ?? 0;
      const close = r.day?.close ?? 0;
      const price = vwap > 0 ? vwap : close;
      if (price > 0) chainOpenValue += oi * price * 100;
    }
    chainOpenValue = Math.round(chainOpenValue);

    const coverage: TickerCoverage = {
      scannedCount: rawResults.length,
      hitPageLimit,
      hitPageLimitAbove,
      hitPageLimitBelow,
      underlyingPrice,
      chainOpenValue,
    };

    // Convert raw Polygon results to FlowEntry objects (quality-filtered)
    const entries: FlowEntry[] = [];
    for (const r of rawResults) {
      const entry = resultToEntry(r, symbol, today, scanNow, hitPageLimit);
      if (entry) entries.push(entry);
    }

    return { entries, coverage };
  } catch (err) {
    logger.warn({ err, symbol }, "options-flow: ticker scan failed, skipping");
    return { entries: [], coverage: emptyCoverage };
  }
}

// ---------------------------------------------------------------------------
// Full scan
// ---------------------------------------------------------------------------

const BATCH_SIZE = 12;
const BATCH_DELAY_MS = 150;

export async function runFlowScan(maxDteDays = 90): Promise<FlowScanResult> {
  const now = new Date();
  const scanNow = now.getTime();
  // Use ET trading date — NOT the UTC date. At e.g. 11 PM UTC the UTC date has
  // rolled to tomorrow, but the US trading day is still today in ET.
  const todayISO = getEtDate();
  // maxDteISO: ET-formatted date 90 days from now (DST-aware via Intl).
  const maxDteISO = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" })
    .format(new Date(Date.now() + maxDteDays * 86_400_000));

  // Guard: reject any excluded instruments (ETF/ETP/index) that may have been
  // accidentally added to FLOW_UNIVERSE. Logs a warning per offender.
  const universe = FLOW_UNIVERSE.filter((sym) => !isExcludedInstrument(sym));

  logger.info(
    { tickers: universe.length, maxDteDays },
    "options-flow: starting full scan"
  );

  // ── Step 1: Pre-fetch underlying prices for ATM anchoring (one batch call) ──
  // The bi-directional scan splits the chain at spot price. We fetch all prices
  // upfront so scanOneTicker can run both sides in parallel without a seed call.
  const stockPrices = await fetchUnderlyingPrices(universe);
  logger.info(
    { resolved: stockPrices.size, of: universe.length },
    "options-flow: underlying prices pre-fetched for ATM anchoring"
  );

  // ── Step 2: Scan all tickers in batches ───────────────────────────────────
  // Adaptive page budget: tickers in _wideTickerSet (hit page limit last scan)
  // get WIDE_TICKER_MAX_PAGES pages per side; others get MAX_PAGES_PER_SIDE.
  const allEntries: FlowEntry[] = [];
  const perTickerCoverage: Record<string, TickerCoverage> = {};
  let scannedTickers = 0;
  let wideTickerCount = 0;

  for (let i = 0; i < universe.length; i += BATCH_SIZE) {
    const batch = universe.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((sym) => {
        const underlyingPrice = stockPrices.get(sym.toUpperCase()) ?? 0;
        const maxPages = _wideTickerSet.has(sym.toUpperCase())
          ? WIDE_TICKER_MAX_PAGES
          : MAX_PAGES_PER_SIDE;
        return scanOneTicker(sym, underlyingPrice, todayISO, maxDteISO, scanNow, maxPages);
      })
    );
    for (let j = 0; j < results.length; j++) {
      const r = results[j];
      const sym = batch[j];
      if (r.status === "fulfilled") {
        allEntries.push(...r.value.entries);
        perTickerCoverage[sym] = r.value.coverage;
        scannedTickers++;
        if (_wideTickerSet.has(sym.toUpperCase())) wideTickerCount++;
      }
    }
    if (i + BATCH_SIZE < universe.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  // ── Update wide-ticker set for the NEXT scan ───────────────────────────────
  // Any ticker that hit the page limit this scan gets the wider budget next run.
  // This replaces (not accumulates) the prior set — tickers that no longer hit
  // the cap revert to the default budget automatically.
  _wideTickerSet = new Set(
    Object.entries(perTickerCoverage)
      .filter(([, cov]) => cov.hitPageLimit)
      .map(([sym]) => sym.toUpperCase())
  );

  const newWideTruncatedCount = _wideTickerSet.size;
  logger.info(
    { wideTickerCount, newWideTruncatedCount, wideTickerMaxPages: WIDE_TICKER_MAX_PAGES },
    "options-flow: adaptive page budget — wide tickers this scan / still truncated next scan"
  );

  // Log coverage summary for wide-chain single-name equities (post-ETF-purge)
  const watchTickers = ["NVDA", "TSLA", "AAPL", "META"];
  const coverageSummary = Object.fromEntries(
    watchTickers
      .filter((t) => perTickerCoverage[t])
      .map((t) => [t, {
        scanned: perTickerCoverage[t].scannedCount,
        hitLimit: perTickerCoverage[t].hitPageLimit,
        hitAbove: perTickerCoverage[t].hitPageLimitAbove,
        hitBelow: perTickerCoverage[t].hitPageLimitBelow,
        atm: perTickerCoverage[t].underlyingPrice,
      }])
  );
  logger.info({ coverage: coverageSummary }, "options-flow: ATM-anchor coverage — key tickers");

  logger.info(
    { scannedTickers, rawContracts: allEntries.length },
    "options-flow: scan complete, building summary"
  );

  const scannedAt = now.toISOString();
  const callCount = allEntries.filter((e) => e.contractType === "call").length;
  const putCount = allEntries.filter((e) => e.contractType === "put").length;
  const totalPremium = allEntries.reduce((s, e) => s + e.approxPremium, 0);
  const avgSpikeRatio =
    allEntries.length > 0
      ? parseFloat(
          (allEntries.reduce((s, e) => s + e.spikeRatio, 0) / allEntries.length).toFixed(2)
        )
      : 0;

  const summary: FlowSummary = {
    totalFlows: allEntries.length,
    avgSpikeRatio,
    callPutRatio:
      putCount > 0 ? parseFloat((callCount / putCount).toFixed(2)) : null,
    callCount,
    putCount,
    scannedTickers,
    scannedAt,
    totalPremium,
  };

  const result: FlowScanResult = {
    flows: allEntries,
    summary,
    scannedAt,
    perTickerCoverage,
  };

  scanCache = { result, at: Date.now() };
  return result;
}

// ---------------------------------------------------------------------------
// Public: get cached scan, or run fresh if stale
// ---------------------------------------------------------------------------

export async function getFlowScan(
  opts: { forceRefresh?: boolean; maxDteDays?: number } = {}
): Promise<FlowScanResult> {
  const { forceRefresh = false, maxDteDays = 90 } = opts;

  if (!forceRefresh && scanCache && Date.now() - scanCache.at < CACHE_TTL_MS) {
    logger.info(
      { ageMs: Date.now() - scanCache.at },
      "options-flow: serving cached scan"
    );
    return scanCache.result;
  }

  return runFlowScan(maxDteDays);
}

export function getCacheAge(): number | null {
  return scanCache ? Date.now() - scanCache.at : null;
}

// ---------------------------------------------------------------------------
// Trades-based sweep enrichment (primary "Since" source)
//
// Two-pass lookup per contract:
//   Pass 1 — daily bars → peak volume day (same as inference pass 1)
//   Pass 2 — v3/trades for that day → sweepAnalysis() → exact burst start time
//
// Falls back to the already-set detectedAt (inferred minute-bar peak) when
// trades return empty or fail.  Both values are preserved on the entry so the
// UI can show them side-by-side and the acceptance test can compare.
// ---------------------------------------------------------------------------

// ── Finding 1 fix — PROPER IMPLEMENTATION (after A1 diagnosis) ───────────
//
// A1 diagnosis confirmed: Polygon Developer plan DOES give 15-min delayed
// access to today's trades. The earlier NOT_AUTHORIZED was a timezone bug:
// the server runs UTC so `new Date().toISOString()` at 11 PM ET returns
// tomorrow's UTC date (e.g., "2026-08-13" when ET trading day is "2026-08-12").
// Polygon correctly rejects a date with no US market activity.
//
// Fix: always pass ET trading date (getEtDate()) as todayISO.
//
// Two-concern split (audit spec):
//   Pass 1 (daily bars)  → originDayISO: when was the position originally built?
//                          Date only — no trades fetch from that day.
//   Pass 2 (v3/trades)   → TODAY's ET date prints → sweepAnalysis() →
//                          sweepStartMs + ALL composition stats.
//
// Composition (blockPct, RETAIL_DISTRIBUTED, printStats) is ALWAYS from today's
// prints. The 60-day peak-day lookup is ONLY for the "built [date]" origin label.
interface TradesCacheEntry {
  todayResult: SweepAnalysisResult | null; // today's ET-date prints — composition + timing
  originDayISO: string | null;             // peak-volume day — "built [date]" label in UI
  truncated: boolean;                      // today's prints hit page cap — stats are incomplete
  /** Raw prints stored for spread detection (cross-contract timing match). */
  rawPrints: import("./trades-client").PrintRecord[];
}
type SweepAnalysisResult = NonNullable<ReturnType<typeof sweepAnalysis>>;
interface TradesCache { date: string; map: Map<string, TradesCacheEntry> }
let _tradesCache: TradesCache = { date: "", map: new Map() };

/**
 * Return today's raw prints for a contract ticker.
 * Used by runSpreadNetting (spread-detector.ts) for cross-contract timing matching.
 * Returns [] when the contract was not enriched or had no trades today.
 */
export function getContractRawPrints(contractTicker: string): import("./trades-client").PrintRecord[] {
  return _tradesCache.map.get(contractTicker)?.rawPrints ?? [];
}

// Raised from 10 → 25 to match ENRICH_CONCURRENCY. Polygon Developer plan has
// no hard per-minute rate limit; the lower default was conservative.
const TRADES_CONCURRENCY = 25;
const TRADES_BATCH_DELAY = 150;

export interface EnrichWithTradesOpts {
  /** When true, skip pass 1 (60-day daily bars for origin date). Use this for
   *  pre-formation enrichment where only blockPrintDollars is needed for the
   *  institutional gate. Origin date can be fetched post-formation for the
   *  much smaller dominant-contract pool. Default: false (run both passes). */
  skipOriginDay?: boolean;
}

/**
 * Primary enrichment pass. Must be called AFTER enrichWithFirstSpikeDate
 * so detectedAt is already set as the inferred fallback.
 *
 * Pass 1 (daily bars)  → originDayISO only (60-day lookback → peak volume day)
 * Pass 2 (v3/trades)   → today's ET-date prints → composition + sweep timing
 *
 * todayISO MUST be the ET trading date (getEtDate()), never the raw UTC date.
 *
 * opts.skipOriginDay=true → skip pass 1 (origin date only); use for
 * pre-formation enrichment where only print composition matters.
 */
export async function enrichWithTrades(
  entries: FlowEntry[],
  todayISO: string,
  opts: EnrichWithTradesOpts = {},
): Promise<void> {
  const { skipOriginDay = false } = opts;

  if (_tradesCache.date !== todayISO) {
    _tradesCache = { date: todayISO, map: new Map() };
  }
  const cache = _tradesCache.map;

  const uniqueTickers = [...new Set(entries.map((e) => e.contractTicker))];
  const toFetch = uniqueTickers.filter((ct) => !cache.has(ct));

  if (toFetch.length > 0) {
    // ── Pass 1: daily bars → origin date (for "built [date]" display ONLY) ─
    // NOTE: today's partial bar is not returned by Polygon daily aggs during
    // live market hours, so the peak day here is always ≤ yesterday. That is
    // intentional — this pass answers "when was the position originally built?"
    // It does NOT control which day's trades we fetch in Pass 2.
    const originDayMap = new Map<string, string>(); // ct → originDayISO

    if (!skipOriginDay) {
      // ── Pass 1: daily bars → origin date (for "built [date]" display ONLY) ─
      // Skipped when skipOriginDay=true (pre-formation enrichment — only print
      // composition is needed for the $100K institutional gate).
      const fromISO = getEtDateMinus(FIRST_SPIKE_LOOKBACK);
      logger.info({ count: toFetch.length }, "options-flow: trades pass 1 — origin day lookup");

      for (let i = 0; i < toFetch.length; i += ENRICH_CONCURRENCY) {
        await Promise.allSettled(
          toFetch.slice(i, i + ENRICH_CONCURRENCY).map(async (ct) => {
            try {
              const path =
                `/v2/aggs/ticker/${encodeURIComponent(ct)}/range/1/day/${fromISO}/${todayISO}` +
                `?adjusted=true&limit=${FIRST_SPIKE_LOOKBACK}&sort=asc`;
              const json = await polygonGet(path) as { results?: { t: number; v: number }[] };
              const bars = (json.results ?? []).filter((b) => b.v >= FIRST_SPIKE_MIN_VOL);
              const peak = bars.reduce<{ t: number; v: number } | null>(
                (best, b) => (!best || b.v > best.v ? b : best), null
              );
              if (peak) {
                // Convert bar timestamp (ms, midnight UTC of that trading day) to date.
                // Bars are aligned to ET midnight via Polygon's calendar.
                const barDateISO = new Date(peak.t - 4 * 60 * 60 * 1000).toISOString().slice(0, 10);
                originDayMap.set(ct, barDateISO);
              }
            } catch {
              // Error fetching origin — still proceed to fetch today's prints
            }
          })
        );
        if (i + ENRICH_CONCURRENCY < toFetch.length) await sleep(ENRICH_BATCH_DELAY);
      }
    } else {
      logger.info({ count: toFetch.length }, "options-flow: trades pass 1 — skipped (skipOriginDay)");
    }

    // ── Pass 2: TODAY's v3/trades → composition + sweep timing ────────────
    // Always uses todayISO (ET trading date). A1 diagnosis confirmed 15-min
    // delayed access to today's full session is available on Developer plan.
    // Composition (blockPct, RETAIL_DISTRIBUTED) always reflects today's activity.
    // When skipOriginDay=true, originDayMap is empty — originDayISO will be null
    // in the cache entry; the post-formation full pass will backfill it.
    logger.info({ count: toFetch.length }, "options-flow: trades pass 2 — today's prints");

    for (let i = 0; i < toFetch.length; i += TRADES_CONCURRENCY) {
      await Promise.allSettled(
        toFetch.slice(i, i + TRADES_CONCURRENCY).map(async (ct) => {
          const originDayISO = originDayMap.get(ct) ?? null;
          try {
            const { prints, truncated } = await fetchTrades(ct, todayISO);
            const todayResult = sweepAnalysis(prints);
            cache.set(ct, { todayResult, originDayISO, truncated, rawPrints: prints });
            if (todayResult && todayResult.conditionCodes.length > 0) {
              recordConditionCodes(todayResult.conditionCodes, ct, todayISO);
            }
          } catch {
            cache.set(ct, { todayResult: null, originDayISO, truncated: false, rawPrints: [] });
          }
        })
      );
      if (i + TRADES_CONCURRENCY < toFetch.length) await sleep(TRADES_BATCH_DELAY);
    }

    logger.info({ skipOriginDay, resolved: cache.size }, "options-flow: trades enrichment complete");
  }

  // ── Stamp entries ─────────────────────────────────────────────────────
  for (const entry of entries) {
    const cached = cache.get(entry.contractTicker);
    if (!cached) continue;

    const { todayResult, originDayISO, truncated } = cached;

    // Origin date — when position was first (or most aggressively) built.
    // Displayed as "built [date]" in the Since column when ≠ today.
    if (originDayISO) entry.originDayISO = originDayISO;

    if (truncated) entry.printsTruncated = true;

    if (todayResult) {
      // Sweep timing: today's dominant burst start
      entry.sweepStartMs   = todayResult.sweepStartMs;
      entry.sinceSource    = "prints";
      entry.dominantBurst  = todayResult.dominantBurst;

      // Composition: always from today's prints (audit Finding 1 — fully implemented)
      entry.printStats         = todayResult.printStats;
      entry.conditionCodesSeen = todayResult.conditionCodes;

      // RETAIL_DISTRIBUTED: suppress when prints are truncated (may have missed
      // block prints that were cut off at the page cap).
      entry.isRetailDistributed =
        !truncated &&
        todayResult.printStats.avgPrintSize < 5 &&
        todayResult.printStats.maxPrintSize < 100 &&
        todayResult.printStats.pctVolumeFrom100Plus < 10;

      entry.blockPrintDollars  = todayResult.printStats.maxPrintDollars;
      entry.blockVolumeDollars = todayResult.printStats.blockVolumeDollars;
    } else {
      // No prints today — detectedAt (inferred) is the fallback
      entry.sinceSource = "inferred";
    }
  }
}

// ---------------------------------------------------------------------------
// First-spike date enrichment
//
// For each dominant contract in the signals view, queries Polygon's daily
// aggregate bars (free on Starter plan) to find the first day the contract had
// meaningful volume — the day the institutional position was originally built.
//
// "Meaningful" = vol ≥ 100 contracts.  This filters single-lot retail prints
// and correctly identifies the session when accumulation started.
//
// Results are cached in-memory keyed by contractTicker for the current trading
// day, so repeated calls (multiple page loads within a scan window) are
// instant — no extra Polygon calls.
// ---------------------------------------------------------------------------

interface FirstSpikeCache {
  date: string;
  map: Map<string, number>; // contractTicker → first-spike bar open time (ms)
}

let _firstSpikeCache: FirstSpikeCache = { date: "", map: new Map() };

const FIRST_SPIKE_MIN_VOL = 100;   // minimum contracts on a day to count as a spike
const FIRST_SPIKE_LOOKBACK = 60;   // days of daily bars to fetch
const ENRICH_CONCURRENCY  = 25;    // parallel Polygon calls per batch
const ENRICH_BATCH_DELAY  = 100;   // ms between batches

/**
 * Mutates `detectedAt` on each supplied FlowEntry to the exact minute the
 * largest single-day volume spike hit on that contract (using a 2-pass lookup):
 *
 *   Pass 1 — daily bars (60-day lookback): find the day with peak volume.
 *   Pass 2 — 1-minute bars for that day: find the minute with peak volume.
 *
 * The resulting timestamp has intraday precision (e.g. Aug 11 at 2:47 PM ET).
 * Falls back to `day.last_updated` (already on the entry) if no qualifying
 * bar is found or a fetch fails.
 *
 * Call with ONLY the dominant contracts from computed signals (~200–600
 * entries), never the full 49K raw scan universe.  Results are cached in
 * memory for the current trading day so repeated calls are instant.
 */
export async function enrichWithFirstSpikeDate(
  entries: FlowEntry[],
  todayISO: string,
): Promise<void> {
  // Reset cache on a new trading day
  if (todayISO !== _firstSpikeCache.date) {
    _firstSpikeCache = { date: todayISO, map: new Map() };
  }
  const cache = _firstSpikeCache.map;

  const uniqueTickers = [...new Set(entries.map((e) => e.contractTicker))];
  const toFetch = uniqueTickers.filter((ct) => !cache.has(ct));

  if (toFetch.length === 0) {
    for (const entry of entries) {
      const ms = cache.get(entry.contractTicker);
      if (ms) entry.detectedAt = ms;
    }
    return;
  }

  // ── Pass 1: daily bars → peak volume day per contract ────────────────────
  const fromISO = new Date(new Date(todayISO).getTime() - FIRST_SPIKE_LOOKBACK * 86_400_000)
    .toISOString().slice(0, 10);

  logger.info({ count: toFetch.length }, "options-flow: pass 1 — daily bars for peak day");

  // peakDayMap: contractTicker → { dayISO, vol }
  const peakDayMap = new Map<string, { dayISO: string; vol: number }>();

  for (let i = 0; i < toFetch.length; i += ENRICH_CONCURRENCY) {
    await Promise.allSettled(
      toFetch.slice(i, i + ENRICH_CONCURRENCY).map(async (ct) => {
        try {
          const path =
            `/v2/aggs/ticker/${encodeURIComponent(ct)}/range/1/day/${fromISO}/${todayISO}` +
            `?adjusted=true&limit=${FIRST_SPIKE_LOOKBACK}&sort=asc`;
          const json = (await polygonGet(path)) as {
            results?: { t: number; v: number }[];
          };

          const bars = (json.results ?? []).filter((b) => b.v >= FIRST_SPIKE_MIN_VOL);
          const peak = bars.reduce<{ t: number; v: number } | null>(
            (best, b) => (!best || b.v > best.v ? b : best),
            null
          );

          if (peak) {
            peakDayMap.set(ct, {
              dayISO: new Date(peak.t).toISOString().slice(0, 10),
              vol: peak.v,
            });
          } else {
            cache.set(ct, 0); // no qualifying day — keep day.last_updated
          }
        } catch {
          cache.set(ct, 0);
        }
      })
    );
    if (i + ENRICH_CONCURRENCY < toFetch.length) await sleep(ENRICH_BATCH_DELAY);
  }

  // ── Pass 2: 1-minute bars for each contract's peak day → exact spike minute
  const toEnrichMinute = [...peakDayMap.entries()]; // [ct, { dayISO, vol }]

  logger.info({ count: toEnrichMinute.length }, "options-flow: pass 2 — minute bars for spike time");

  for (let i = 0; i < toEnrichMinute.length; i += ENRICH_CONCURRENCY) {
    await Promise.allSettled(
      toEnrichMinute.slice(i, i + ENRICH_CONCURRENCY).map(async ([ct, { dayISO }]) => {
        try {
          const path =
            `/v2/aggs/ticker/${encodeURIComponent(ct)}/range/1/minute/${dayISO}/${dayISO}` +
            `?adjusted=true&limit=500&sort=asc`;
          const json = (await polygonGet(path)) as {
            results?: { t: number; v: number }[];
          };

          const minBars = (json.results ?? []).filter((b) => b.v > 0);
          const peakMin = minBars.reduce<{ t: number; v: number } | null>(
            (best, b) => (!best || b.v > best.v ? b : best),
            null
          );

          cache.set(ct, peakMin ? peakMin.t : 0);
        } catch {
          cache.set(ct, 0);
        }
      })
    );
    if (i + ENRICH_CONCURRENCY < toEnrichMinute.length) await sleep(ENRICH_BATCH_DELAY);
  }

  logger.info({ resolved: cache.size }, "options-flow: enrichment complete");

  // Stamp entries — 0 means keep the existing day.last_updated fallback
  for (const entry of entries) {
    const ms = cache.get(entry.contractTicker);
    if (ms) entry.detectedAt = ms;
  }
}
