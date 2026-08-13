/**
 * Unusual Options Flow Scanner
 *
 * Scans a broad universe of ~180 liquid US option tickers via Polygon's snapshot
 * endpoint and surfaces contracts where day.volume / open_interest exceeds a
 * configured threshold — the primary signal for unusual/institutional activity.
 *
 * Data level: ~15-min delayed (Polygon Starter plan).
 * Scan results are cached server-side for 5 minutes.
 */

import { logger } from "./logger";
import { fetchTrades, type FetchTradesResult } from "./trades-client";
import { sweepAnalysis, type BurstSummary, type PrintStats } from "./sweep-analysis";
import { recordConditionCodes } from "./condition-telemetry";

export type { BurstSummary, PrintStats };

const POLYGON_BASE = "https://api.polygon.io";
const API_KEY = process.env.POLYGON_API_KEY ?? "";

// ---------------------------------------------------------------------------
// Ticker Universe (~180 most liquid optionable US tickers + ETFs)
// Covers the vast majority of real US options volume.
// ---------------------------------------------------------------------------

export const FLOW_UNIVERSE: string[] = [
  // ── Index & Volatility ETFs ────────────────────────────────────────────
  "SPY", "QQQ", "IWM", "DIA",
  "VXX", "UVXY",
  "TQQQ", "SQQQ", "SPXS", "SPXU",
  "SOXL", "SOXS",

  // ── Sector ETFs ───────────────────────────────────────────────────────
  "XLF", "XLK", "XLE", "XLV", "XLI", "XLY", "XLB", "XLC", "XLU", "XLP",
  "GLD", "SLV", "USO", "TLT", "HYG",
  "EEM", "FXI", "KWEB", "ARKK", "ARKG",

  // ── Mega-cap Tech ─────────────────────────────────────────────────────
  "AAPL", "MSFT", "GOOG", "GOOGL", "META", "AMZN", "NVDA", "TSLA",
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
  blockVolumeDollars?: number;     // sum of dollar value of ALL prints ≥ 100 lots on this contract
  originDayISO?: string;           // date of peak-volume day from 60-day lookback (when position was built)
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

export interface FlowScanResult {
  flows: FlowEntry[];
  summary: FlowSummary;
  scannedAt: string;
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

// Max pages to fetch per ticker — prevents one illiquid name from hanging the batch.
// At 250 contracts/page this covers 750 contracts per ticker, which is sufficient
// for all but the deepest option chains (SPY/QQQ which can have 2000+ strikes).
const MAX_PAGES_PER_TICKER = 3;

async function scanOneTicker(
  symbol: string,
  todayISO: string,
  maxDteISO: string,
  scanNow: number,
): Promise<FlowEntry[]> {
  // Polygon v3/snapshot/options supports sort=strike_price and sort=expiration_date only.
  // We fetch pages ordered by strike ascending, then filter for dayVol > 0 ourselves.
  const firstPath =
    `/v3/snapshot/options/${encodeURIComponent(symbol)}` +
    `?expiration_date.gte=${todayISO}&expiration_date.lte=${maxDteISO}` +
    `&limit=250&order=asc&sort=strike_price`;

  try {
    const today = new Date(todayISO + "T00:00:00Z");
    const entries: FlowEntry[] = [];

    // Paginate — follow next_url up to MAX_PAGES_PER_TICKER pages
    let nextUrl: string | undefined = firstPath;
    let page = 0;

    while (nextUrl && page < MAX_PAGES_PER_TICKER) {
      const json = (await polygonGet(nextUrl)) as {
        results?: PolygonOptionResult[];
        next_url?: string;
      };
      page++;
      nextUrl = json.next_url;

      if (!json.results?.length) break;

    for (const r of json.results) {
      const dayVol = r.day?.volume ?? 0;
      const oi = r.open_interest ?? 0;

      // VWAP is the session average price — far more reliable than day.close
      // which can be a single stale print from hours ago. Fall back to close.
      const vwap     = r.day?.vwap   ?? 0;
      const close    = r.day?.close  ?? 0;
      const refPrice = vwap > 0 ? vwap : close;   // used for premium calc
      const lastPrice = close > 0 ? close : vwap; // still report last trade

      const underlying = r.underlying_asset?.price ?? 0;

      // Hard quality floors — these are noise, not signal:
      //   • No volume today → nothing to detect
      //   • No tradeable price → can't compute premium
      //   • No underlying price → can't compute OTM%
      if (dayVol <= 0 || refPrice <= 0.01 || lastPrice <= 0.01 || underlying <= 0) continue;

      const strike = r.details.strike_price;
      const expiry = r.details.expiration_date;
      const contractType = r.details.contract_type === "put" ? "put" : "call";

      // DTE
      const expiryMs = new Date(expiry + "T00:00:00Z").getTime();
      const dte = Math.max(0, Math.round((expiryMs - today.getTime()) / 86_400_000));

      // Skip today's expiry — those are settlement/exercise transactions, not
      // new institutional positioning. Their OI is 0 by close-of-day and they
      // inflate both spike counts and premium totals with intrinsic-value noise.
      if (dte === 0) continue;

      // OTM%: positive = OTM (option needs to move further to be in-the-money),
      //        negative = ITM (already in the money).
      let otmPct: number | null = null;
      if (underlying > 0) {
        if (contractType === "call") {
          otmPct = parseFloat((((strike - underlying) / underlying) * 100).toFixed(1));
        } else {
          otmPct = parseFloat((((underlying - strike) / underlying) * 100).toFixed(1));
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
      if (timeValue < 0.05) continue;

      // approxPremium uses VWAP (session average) so a single end-of-day print at
      // an extreme price doesn't distort the total. vol × vwap × 100 = notional.
      const approxPremium = Math.round(dayVol * refPrice * 100);

      entries.push({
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
        // yesterday.  Fall back to DB first-seen (stamped below in runFlowScan) if absent.
        detectedAt: r.day?.last_updated
          ? Math.round(r.day.last_updated / 1_000_000)
          : scanNow,
        iv: r.implied_volatility != null && r.implied_volatility > 0 ? parseFloat(r.implied_volatility.toFixed(4)) : null,
        delta: r.greeks?.delta != null ? parseFloat(r.greeks.delta.toFixed(4)) : null,
        gamma: r.greeks?.gamma != null ? parseFloat(r.greeks.gamma.toFixed(6)) : null,
        theta: r.greeks?.theta != null ? parseFloat(r.greeks.theta.toFixed(4)) : null,
      });
    }
    } // end while pagination loop

    return entries;
  } catch (err) {
    logger.warn({ err, symbol }, "options-flow: ticker scan failed, skipping");
    return [];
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
  const todayISO = now.toISOString().slice(0, 10);
  const maxDate = new Date(now.getTime() + maxDteDays * 86_400_000);
  const maxDteISO = maxDate.toISOString().slice(0, 10);

  logger.info(
    { tickers: FLOW_UNIVERSE.length, maxDteDays },
    "options-flow: starting full scan"
  );

  const allEntries: FlowEntry[] = [];
  let scannedTickers = 0;

  for (let i = 0; i < FLOW_UNIVERSE.length; i += BATCH_SIZE) {
    const batch = FLOW_UNIVERSE.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((sym) => scanOneTicker(sym, todayISO, maxDteISO, scanNow))
    );
    for (const r of results) {
      if (r.status === "fulfilled") {
        allEntries.push(...r.value);
        scannedTickers++;
      }
    }
    if (i + BATCH_SIZE < FLOW_UNIVERSE.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }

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
          (
            allEntries.reduce((s, e) => s + e.spikeRatio, 0) / allEntries.length
          ).toFixed(2)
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

// ── Finding 1 fix (Plan-constrained) ─────────────────────────────────────
//
// Polygon Developer plan gives access to v3/trades for dates up to YESTERDAY.
// Today's intraday prints return NOT_AUTHORIZED (data not finalized until
// after close processing, possibly next morning).
//
// The day-mismatch bug the audit identified:
//   Old: composition from peak-volume day (could be weeks ago) ÷ today's premium
//   → blockPct and RETAIL_DISTRIBUTED evaluated against the wrong market session.
//
// Fix (within API constraints):
//   - compositionDayISO: the day whose prints we used. If it's yesterday or
//     the peak day ≤ 2 trading days ago, composition is considered "current."
//     If the peak day is weeks ago, the composition stats are explicitly flagged
//     as stale and not presented as facts about today's activity.
//   - originDayISO: same as compositionDayISO in most cases; surfaced in UI as
//     "built [date]" when different from today.
//   - Full separation of composition from origin is possible only when the plan
//     supports today's intraday trades. Until then, we use the most recent
//     available day's prints and tag the staleness.
interface TradesCacheEntry {
  result: SweepAnalysisResult | null;
  compositionDayISO: string | null;  // day whose prints were used for composition
  originDayISO: string | null;       // same as compositionDayISO (peak-volume day)
  truncated: boolean;                // prints hit page cap — stats are incomplete
}
type SweepAnalysisResult = NonNullable<ReturnType<typeof sweepAnalysis>>;
interface TradesCache { date: string; map: Map<string, TradesCacheEntry> }
let _tradesCache: TradesCache = { date: "", map: new Map() };

const TRADES_CONCURRENCY = 10; // lower than aggs — trades pages are heavier
const TRADES_BATCH_DELAY = 150;

// Maximum calendar days before a composition day is considered stale.
// Composition from the peak-volume day is "current" when that day is within
// this window (≤ 2 days old). Beyond that, blockPct and RETAIL_DISTRIBUTED
// should not be shown as facts about today's activity.
const COMPOSITION_STALE_DAYS = 2;

/**
 * Primary enrichment pass. Must be called AFTER enrichWithFirstSpikeDate
 * so detectedAt is already set as the inferred fallback.
 *
 * Pass 1 (daily bars)  → peak-volume day → compositionDayISO / originDayISO
 * Pass 2 (v3/trades)   → prints for the peak day → sweepAnalysis() →
 *                        sweepStartMs, printStats, blockVolumeDollars, etc.
 *
 * Polygon Developer plan does not expose current-session intraday trades
 * (today's v3/trades return NOT_AUTHORIZED). The most recent authorized data
 * is yesterday's (DELAYED). For composition stats, we use the peak-volume
 * day's prints (usually yesterday for active contracts) and tag compositionDayISO
 * so downstream can flag staleness when the peak day is significantly older.
 */
export async function enrichWithTrades(
  entries: FlowEntry[],
  todayISO: string,
): Promise<void> {
  if (_tradesCache.date !== todayISO) {
    _tradesCache = { date: todayISO, map: new Map() };
  }
  const cache = _tradesCache.map;

  const uniqueTickers = [...new Set(entries.map((e) => e.contractTicker))];
  const toFetch = uniqueTickers.filter((ct) => !cache.has(ct));

  if (toFetch.length > 0) {
    // ── Pass 1: daily bars → peak-volume day ─────────────────────────────
    // This is the compositionDayISO: the day whose prints we will fetch.
    // It is also the originDayISO: when the position was first (or most
    // aggressively) built. Because Polygon daily aggs don't include today's
    // partial bar during live hours, the peak day is always ≤ yesterday.
    const fromISO = new Date(new Date(todayISO).getTime() - FIRST_SPIKE_LOOKBACK * 86_400_000)
      .toISOString().slice(0, 10);

    const peakDayMap = new Map<string, string>(); // ct → peakDayISO

    logger.info({ count: toFetch.length }, "options-flow: trades pass 1 — daily bars");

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
              peakDayMap.set(ct, new Date(peak.t).toISOString().slice(0, 10));
            } else {
              cache.set(ct, { result: null, compositionDayISO: null, originDayISO: null, truncated: false });
            }
          } catch {
            cache.set(ct, { result: null, compositionDayISO: null, originDayISO: null, truncated: false });
          }
        })
      );
      if (i + ENRICH_CONCURRENCY < toFetch.length) await sleep(ENRICH_BATCH_DELAY);
    }

    // ── Pass 2: v3/trades for the peak-volume day ─────────────────────────
    // Fetches peakDayISO (not todayISO) because today's trades are NOT_AUTHORIZED
    // on the Developer plan. Composition stats will be tagged with compositionDayISO
    // so the UI can show staleness warnings for positions built weeks ago.
    const toFetchTrades = [...peakDayMap.entries()];
    logger.info({ count: toFetchTrades.length }, "options-flow: trades pass 2 — v3/trades");

    for (let i = 0; i < toFetchTrades.length; i += TRADES_CONCURRENCY) {
      await Promise.allSettled(
        toFetchTrades.slice(i, i + TRADES_CONCURRENCY).map(async ([ct, peakDayISO]) => {
          try {
            const { prints, truncated } = await fetchTrades(ct, peakDayISO);
            const result = sweepAnalysis(prints);
            cache.set(ct, { result, compositionDayISO: peakDayISO, originDayISO: peakDayISO, truncated });
            if (result && result.conditionCodes.length > 0) {
              recordConditionCodes(result.conditionCodes, ct, todayISO);
            }
          } catch {
            cache.set(ct, { result: null, compositionDayISO: peakDayISO, originDayISO: peakDayISO, truncated: false });
          }
        })
      );
      if (i + TRADES_CONCURRENCY < toFetchTrades.length) await sleep(TRADES_BATCH_DELAY);
    }

    logger.info({ resolved: cache.size }, "options-flow: trades enrichment complete");
  }

  // ── Staleness threshold ───────────────────────────────────────────────
  // Composition is "current" when the peak day is ≤ COMPOSITION_STALE_DAYS ago.
  // Older compositions may reflect a completely different market session, so we
  // suppress blockPct and RETAIL_DISTRIBUTED rather than present stale numbers.
  const staleThresholdISO = new Date(new Date(todayISO).getTime() - COMPOSITION_STALE_DAYS * 86_400_000)
    .toISOString().slice(0, 10);

  // ── Stamp entries ─────────────────────────────────────────────────────
  for (const entry of entries) {
    const cached = cache.get(entry.contractTicker);
    if (!cached) continue;

    const { result, compositionDayISO, originDayISO, truncated } = cached;

    // Origin date — when the position was built. Shown in UI as "built [date]"
    if (originDayISO) entry.originDayISO = originDayISO;

    if (truncated) entry.printsTruncated = true;

    if (result) {
      entry.sweepStartMs      = result.sweepStartMs;
      entry.sinceSource       = "prints";
      entry.dominantBurst     = result.dominantBurst;
      entry.printStats        = result.printStats;
      entry.conditionCodesSeen = result.conditionCodes;

      // Composition stats are only reliable when the peak day is recent.
      // For old positions (built weeks ago), their prints reflect a different
      // session — combining them with today's dominantPremium is misleading.
      const compositionIsCurrent =
        !!compositionDayISO && compositionDayISO >= staleThresholdISO;

      if (compositionIsCurrent) {
        entry.blockPrintDollars  = result.printStats.maxPrintDollars;
        entry.blockVolumeDollars = result.printStats.blockVolumeDollars;

        // RETAIL_DISTRIBUTED: suppress if prints are truncated (may have missed block prints)
        entry.isRetailDistributed =
          !truncated &&
          result.printStats.avgPrintSize < 5 &&
          result.printStats.maxPrintSize < 100 &&
          result.printStats.pctVolumeFrom100Plus < 10;
      } else {
        // Stale composition — zero out block stats so they don't surface in blockPct
        entry.blockPrintDollars  = 0;
        entry.blockVolumeDollars = 0;
        entry.isRetailDistributed = false;
      }
    } else {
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
