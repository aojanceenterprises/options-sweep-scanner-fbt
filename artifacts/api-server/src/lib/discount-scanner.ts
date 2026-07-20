/**
 * Discount Options Scanner
 *
 * Scans option chains for deeply discounted call options.
 * Strategy: for each watched ticker, find calls expiring 45-90 days out,
 * compare current price to the 90-day peak, and classify by discount depth.
 *
 * Tiers:
 *   weekend          = 40-59% off 90-day peak (moderate discount)
 *   black-friday     = 60-74% off 90-day peak (deep discount)
 *   black-friday-plus= 75%+  off 90-day peak  (extreme discount, highest risk/reward)
 */

import { logger } from "./logger";
import { randomUUID } from "crypto";
import { db, optionDiscountsTable } from "@workspace/db";
import { eq, and, not, inArray } from "drizzle-orm";

const POLYGON_BASE = "https://api.polygon.io";
const API_KEY = process.env.POLYGON_API_KEY ?? "";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Backoff with jitter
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

// The Discount Options watchlist — quality stocks & ETFs likely to have
// option chains with meaningful discount opportunities
export const DISCOUNT_WATCHLIST: Record<string, string> = {
  // Commodities / Safe-haven ETFs
  SLV: "iShares Silver Trust",
  GLD: "SPDR Gold Shares",
  // Tech mega-caps
  MSFT: "Microsoft",
  ORCL: "Oracle",
  NVDA: "NVIDIA",
  AMD: "AMD",
  META: "Meta Platforms",
  GOOGL: "Alphabet",
  AMZN: "Amazon",
  AAPL: "Apple",
  // Broad market ETFs
  SPY: "S&P 500 ETF",
  QQQ: "Nasdaq-100 ETF",
  IWM: "Russell 2000 ETF",
  // Crypto-adjacent
  COIN: "Coinbase",
  MSTR: "MicroStrategy",
  // High-volatility momentum
  TSLA: "Tesla",
  PLTR: "Palantir",
};

export function classifyTier(discountPct: number): "weekend" | "black-friday" | "black-friday-plus" | null {
  if (discountPct >= 75) return "black-friday-plus";
  if (discountPct >= 60) return "black-friday";
  if (discountPct >= 40) return "weekend";
  return null; // not discounted enough
}

interface SnapshotResult {
  contractTicker: string;
  strike: number;
  expiry: string;
  currentPrice: number;
  underlyingPrice: number;
  openInterest: number;
  dayVolume: number;
  dte: number;
}

/**
 * Fetch option chain snapshot for a ticker and return viable OTM call contracts.
 *
 * Strategy filters:
 *   - DTE 30-120 days  (wide enough to find real opportunities)
 *   - Strike >= underlying price * 0.98  (at-the-money or out-of-the-money only)
 *   - Current premium $0.05 – $15  (cheap OTM options, kills the expensive ITM noise)
 *   - Open interest >= 25           (enough liquidity to have a real market)
 *   - Day volume >= 10              (proxy for tight bid-ask spread)
 *
 * Results sorted by strike ascending so OTM contracts are evaluated from ATM outward.
 */
async function fetchViableContracts(symbol: string): Promise<SnapshotResult[]> {
  const now = new Date();
  const minDate = new Date(now.getTime() + 14 * 86400000);  // 14-day minimum DTE
  const maxDate = new Date(now.getTime() + 120 * 86400000);
  const fromStr = minDate.toISOString().slice(0, 10);
  const toStr = maxDate.toISOString().slice(0, 10);

  const path = `/v3/snapshot/options/${encodeURIComponent(symbol)}?contract_type=call&expiration_date.gte=${fromStr}&expiration_date.lte=${toStr}&limit=250&order=asc&sort=strike_price`;

  const json = (await polygonGet(path)) as {
    results?: Array<{
      details: { ticker: string; strike_price: number; expiration_date: string };
      day?: { close?: number; volume?: number };
      open_interest?: number;
      underlying_asset?: { price?: number };
    }>;
  };

  if (!json.results?.length) return [];

  const todayMs = Date.now();

  return json.results
    .filter((r) => {
      const price = r.day?.close ?? 0;
      const oi = r.open_interest ?? 0;
      const vol = r.day?.volume ?? 0;
      const underlyingPrice = r.underlying_asset?.price ?? 0;
      const strike = r.details.strike_price;

      // Must have a valid underlying price — skip if Polygon didn't return one.
      // (ETFs and some large-caps sometimes don't populate underlying_asset.price)
      if (underlyingPrice <= 0) return false;

      // OTM band: at-the-money to 12% out-of-the-money.
      // Lower bound (0.98x) — kills expensive deep-ITM calls.
      // Upper bound (1.12x) — tight band so options are realistically close
      // to the money; anything beyond 12% OTM is too far for this strategy.
      const isOTMorATM =
        strike >= underlyingPrice * 0.98 && strike <= underlyingPrice * 1.12;
      // Dollar-range premiums with real value remaining.
      // $1.00 floor: sub-dollar options are YOLO plays with near-zero probability;
      // $15 ceiling: keeps out expensive deep-ITM noise.
      const isCheap = price >= 1.00 && price <= 15.00;
      // Liquid enough to have a real market — higher vol = tighter spread
      const isLiquid = oi >= 25 && vol >= 25;

      return isOTMorATM && isCheap && isLiquid;
    })
    .map((r) => {
      const expiryMs = new Date(r.details.expiration_date).getTime();
      const dte = Math.round((expiryMs - todayMs) / 86400000);
      return {
        contractTicker: r.details.ticker,
        strike: r.details.strike_price,
        expiry: r.details.expiration_date,
        currentPrice: r.day?.close ?? 0,
        underlyingPrice: r.underlying_asset?.price ?? 0,
        openInterest: r.open_interest ?? 0,
        dayVolume: r.day?.volume ?? 0,
        dte,
      };
    })
    // Sort by volume desc within the filtered set — highest-volume = tightest spreads first
    .sort((a, b) => b.dayVolume - a.dayVolume)
    .slice(0, 25); // up to 25 contracts per ticker to keep history-fetch time manageable
}

interface HistoryResult {
  peakPrice: number;
  peakDate: string;
  bars: Array<{ date: string; close: number }>;
}

/**
 * Fetch 90-day daily bars for an option contract and find the peak.
 */
export async function fetchOptionHistory(contractTicker: string): Promise<HistoryResult | null> {
  const to = new Date();
  const from = new Date(to.getTime() - 90 * 86400000);
  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  const path = `/v2/aggs/ticker/${encodeURIComponent(contractTicker)}/range/1/day/${fromStr}/${toStr}?adjusted=true&sort=asc&limit=200`;

  try {
    const json = (await polygonGet(path)) as {
      results?: Array<{ t: number; c: number; h: number }>;
    };
    if (!json.results?.length) return null;

    const bars = json.results.map((b) => ({
      date: new Date(b.t).toISOString().slice(0, 10),
      close: b.c,
    }));

    let peakPrice = 0;
    let peakDate = bars[0]?.date ?? toStr;
    for (const b of json.results) {
      if (b.h > peakPrice) {
        peakPrice = b.h;
        peakDate = new Date(b.t).toISOString().slice(0, 10);
      }
    }

    return { peakPrice, peakDate, bars };
  } catch {
    return null;
  }
}

interface ScanSummary {
  scannedAt: string;
  totalFound: number;
  newOpportunities: number;
  tickers: string[];
}

/**
 * Full scan: for each watchlist ticker, scan option chain and persist any
 * qualifying discount opportunities to the DB.
 *
 * Existing rows for a ticker are deactivated before inserting fresh results
 * so the UI always shows the latest snapshot.
 */
export async function runDiscountScan(): Promise<ScanSummary> {
  const scannedAt = new Date();
  const tickers = Object.keys(DISCOUNT_WATCHLIST);
  let totalFound = 0;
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
      logger.info({ symbol }, "Discount scan: no viable contracts found — deactivating stale rows");
      await db
        .update(optionDiscountsTable)
        .set({ isActive: false })
        .where(eq(optionDiscountsTable.symbol, symbol))
        .catch(() => {});
      continue;
    }

    const opportunities: Array<typeof optionDiscountsTable.$inferInsert> = [];

    for (const contract of contracts) {
      // Small delay between history fetches to avoid rate-limiting
      await sleep(200);

      let history: HistoryResult | null = null;
      try {
        history = await fetchOptionHistory(contract.contractTicker);
      } catch (err) {
        logger.debug({ err, contract: contract.contractTicker }, "History fetch failed");
        continue;
      }

      if (!history || history.peakPrice <= 0) continue;

      const discountPct = ((history.peakPrice - contract.currentPrice) / history.peakPrice) * 100;
      const tier = classifyTier(discountPct);

      if (!tier) continue; // below 40% threshold

      // Trigger date: first bar after peak where the price dropped to the tier threshold.
      // This is the moment the opportunity would have "fired" on the scanner.
      // Thresholds: weekend=60% of peak, black-friday=40%, black-friday-plus=25%
      const tierMultiplier = tier === "black-friday-plus" ? 0.25 : tier === "black-friday" ? 0.40 : 0.60;
      const triggerLevel = history.peakPrice * tierMultiplier;
      let triggerDate: string | null = null;
      let triggerPrice: number | null = null;
      let pastPeak = false;
      for (const bar of history.bars) {
        if (bar.date >= history.peakDate) pastPeak = true;
        if (pastPeak && bar.close <= triggerLevel) {
          triggerDate = bar.date;
          triggerPrice = bar.close;
          break;
        }
      }

      opportunities.push({
        id: randomUUID(),
        symbol,
        companyName,
        contractTicker: contract.contractTicker,
        strike: contract.strike,
        expiry: contract.expiry,
        optionType: "call",
        peakPrice: history.peakPrice,
        peakDate: history.peakDate,
        currentPrice: contract.currentPrice,
        discountPct: Math.round(discountPct * 10) / 10,
        tier,
        underlyingPrice: contract.underlyingPrice,
        openInterest: contract.openInterest,
        dayVolume: contract.dayVolume,
        dte: contract.dte,
        triggerDate: triggerDate ?? undefined,
        triggerPrice: triggerPrice ?? undefined,
        isActive: true,
        scannedAt,
      });
    }

    // Keep only the BEST contract per tier (highest discountPct).
    // This gives at most 3 rows per ticker (one per tier) — clean, not noisy.
    const bestPerTier = new Map<string, typeof opportunities[number]>();
    for (const opp of opportunities) {
      const existing = bestPerTier.get(opp.tier as string);
      if (!existing || (opp.discountPct as number) > (existing.discountPct as number)) {
        bestPerTier.set(opp.tier as string, opp);
      }
    }
    const dedupedOpportunities = Array.from(bestPerTier.values());

    // Insert new records FIRST — dashboard is never empty mid-scan.
    // Then deactivate only the old rows (not the ones we just inserted).
    if (dedupedOpportunities.length > 0) {
      await db.insert(optionDiscountsTable).values(dedupedOpportunities).catch((err) => {
        logger.error({ err, symbol }, "Discount scan: DB insert failed");
      });
      const newIds = dedupedOpportunities.map((o) => o.id as string);
      await db
        .update(optionDiscountsTable)
        .set({ isActive: false })
        .where(
          and(
            eq(optionDiscountsTable.symbol, symbol),
            eq(optionDiscountsTable.isActive, true),
            not(inArray(optionDiscountsTable.id, newIds))
          )
        )
        .catch(() => {});
      totalFound += dedupedOpportunities.length;
      newOpportunities += dedupedOpportunities.length;
      logger.info({ symbol, count: dedupedOpportunities.length, tiers: dedupedOpportunities.map(o => o.tier) }, "Discount scan: inserted opportunities");
    } else {
      // No opportunities found this scan — deactivate old rows for this ticker
      await db
        .update(optionDiscountsTable)
        .set({ isActive: false })
        .where(eq(optionDiscountsTable.symbol, symbol))
        .catch(() => {});
    }

    // Brief pause between tickers
    await sleep(500);
  }

  logger.info({ totalFound, newOpportunities, tickers }, "Discount scan complete");

  return {
    scannedAt: scannedAt.toISOString(),
    totalFound,
    newOpportunities,
    tickers,
  };
}
