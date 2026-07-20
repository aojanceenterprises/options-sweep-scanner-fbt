/**
 * Discount Options Scanner
 *
 * Scans option chains for deeply discounted call options.
 * Strategy: for each watched ticker, find calls expiring 1-120 days out,
 * compare current price to the 90-day peak, and classify by discount depth.
 *
 * Tiers:
 *   yolo             = 35%+  off 90-day peak, 1-6 DTE  (gap-down lottery plays)
 *   short-dated      = 40%+  off 90-day peak, 7-13 DTE (high-risk/reward)
 *   weekend          = 40-59% off 90-day peak, 14+ DTE (moderate discount)
 *   black-friday     = 60-74% off 90-day peak, 14+ DTE (deep discount)
 *   black-friday-plus= 75%+  off 90-day peak, 14+ DTE  (extreme discount)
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
  // Leveraged / Inverse ETFs — deep discounts when the underlying reverses hard
  TQQQ: "ProShares UltraPro QQQ (3x Bull)",
  SQQQ: "ProShares UltraPro Short QQQ (3x Bear)",
  SOXL: "Direxion Daily Semis Bull 3X",
  // Crypto-adjacent
  COIN: "Coinbase",
  MSTR: "MicroStrategy",
  // High-volatility momentum
  TSLA: "Tesla",
  PLTR: "Palantir",
  // High-beta growth & emerging names
  SOFI: "SoFi Technologies",
  ARM:  "Arm Holdings",
  SMCI: "Super Micro Computer",
  RKLB: "Rocket Lab",
  HOOD: "Robinhood Markets",
  IBIT: "iShares Bitcoin Trust",
};

export type DiscountTier = "yolo" | "short-dated" | "weekend" | "black-friday" | "black-friday-plus";

/**
 * Classify a contract into a discount tier.
 *   yolo        2-6 DTE,  35%+ discount — gap-down/bounce plays, pennies to dollars
 *   short-dated 7-13 DTE, 40%+ discount — high-risk/reward weekly plays
 *   weekend+    14+ DTE,  40%+ discount — standard discount tiers
 */
export function classifyTier(discountPct: number, dte: number): DiscountTier | null {
  if (dte < 2) return null;  // 0-1 DTE — skip entirely (too close to expiry)
  if (dte <= 6)  return discountPct >= 35 ? "yolo" : null;
  if (dte <= 13) return discountPct >= 40 ? "short-dated" : null;
  if (discountPct >= 75) return "black-friday-plus";
  if (discountPct >= 60) return "black-friday";
  if (discountPct >= 40) return "weekend";
  return null;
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
 *   - DTE 7-120 days  (7-13 = short-dated tier; 14+ = standard tiers)
 *   - Strike >= underlying price * 0.95  (up to 5% ITM allowed)
 *   - All price/liquidity gates applied post-history-fetch for accuracy
 *
 * Results sorted by strike ascending so OTM contracts are evaluated from ATM outward.
 */
async function fetchViableContracts(symbol: string): Promise<SnapshotResult[]> {
  const now = new Date();
  const minDate = new Date(now.getTime() + 2 * 86400000);   // 2-day minimum DTE — captures yolo (2-6 DTE) plays
  const maxDate = new Date(now.getTime() + 120 * 86400000);
  const fromStr = minDate.toISOString().slice(0, 10);
  const toStr = maxDate.toISOString().slice(0, 10);

  type RawContract = {
    details: { ticker: string; strike_price: number; expiration_date: string };
    day?: { close?: number; volume?: number };
    open_interest?: number;
    underlying_asset?: { price?: number };
  };
  type SnapshotPage = { results?: RawContract[]; next_url?: string };

  // Fetch up to 2 pages (500 contracts) — Polygon's limit=250 per page can cut off
  // longer-dated OTM contracts for high-chain-density tickers like SLV.
  const path = `/v3/snapshot/options/${encodeURIComponent(symbol)}?contract_type=call&expiration_date.gte=${fromStr}&expiration_date.lte=${toStr}&limit=250&order=asc&sort=strike_price`;

  const page1 = (await polygonGet(path)) as SnapshotPage;
  const allRaw: RawContract[] = [...(page1.results ?? [])];

  if (page1.next_url && allRaw.length > 0) {
    // Strip the base URL — polygonGet prepends POLYGON_BASE and appends the key
    const nextPath = page1.next_url.replace("https://api.polygon.io", "").replace(/[?&]apiKey=[^&]+/, "");
    try {
      const page2 = (await polygonGet(nextPath)) as SnapshotPage;
      allRaw.push(...(page2.results ?? []));
    } catch (err) {
      logger.debug({ symbol, err }, "Discount scan: second snapshot page failed — using first page only");
    }
  }

  const json = { results: allRaw };

  if (!json.results?.length) return [];

  const todayMs = Date.now();

  // Polygon bulk snapshots sometimes omit underlying_asset.price for longer-dated
  // contracts while populating it for near-term ones.  All contracts for the same
  // underlying share the same underlying price, so we extract it once from the
  // first result that has a valid value and fall back to that for the others.
  const sharedUnderlyingPrice =
    json.results.find((r) => (r.underlying_asset?.price ?? 0) > 0)
      ?.underlying_asset?.price ?? 0;

  if (sharedUnderlyingPrice <= 0) {
    logger.warn({ symbol }, "Discount scan: no underlying price found in snapshot — skipping ticker");
    return [];
  }

  return json.results
    .filter((r) => {
      // Use per-contract underlying price when available; fall back to the shared value.
      const underlyingPrice = (r.underlying_asset?.price ?? 0) > 0
        ? r.underlying_asset!.price!
        : sharedUnderlyingPrice;
      const strike = r.details.strike_price;

      const expiryMsEarly = new Date(r.details.expiration_date).getTime();
      const dteEarly = Math.round((expiryMsEarly - Date.now()) / 86400000);

      // Strike band: up to 5% ITM to 25% OTM for yolo (1-6 DTE), 22% for others.
      // Yolo plays live slightly further OTM — gap-down crushing moves options
      // that were near-ATM to 8-15% OTM in a single session.
      // This is the ONLY filter applied here — all quality gates come post-history.
      const otmCap = dteEarly <= 6 ? 1.25 : 1.22;
      return strike >= underlyingPrice * 0.95 && strike <= underlyingPrice * otmCap;
    })
    .map((r) => {
      const expiryMs = new Date(r.details.expiration_date).getTime();
      const dte = Math.round((expiryMs - todayMs) / 86400000);
      const underlyingPrice = (r.underlying_asset?.price ?? 0) > 0
        ? r.underlying_asset!.price!
        : sharedUnderlyingPrice;
      return {
        contractTicker: r.details.ticker,
        strike: r.details.strike_price,
        expiry: r.details.expiration_date,
        // -1 = snapshot price missing; use last history bar close instead
        currentPrice: r.day?.close && r.day.close > 0 ? r.day.close : -1,
        underlyingPrice,
        openInterest: r.open_interest ?? 0,
        dayVolume: r.day?.volume ?? 0,
        dte,
      };
    })
    // Reduce to at most N contracts per expiry, capped at 50 total.
    // Yolo (≤6 DTE) gets 8 slots per expiry — gap-down moves can crush multiple
    // strikes in the same weekly, so we want to sample further OTM.
    // Standard tiers keep 5 slots — enough to catch both ATM and OTM discounts.
    .reduce<Array<{contractTicker:string;strike:number;expiry:string;currentPrice:number;underlyingPrice:number;openInterest:number;dayVolume:number;dte:number}>>((acc, c) => {
      const countForExpiry = acc.filter((x) => x.expiry === c.expiry).length;
      const slotsForExpiry = c.dte <= 6 ? 8 : 5;
      if (countForExpiry < slotsForExpiry) acc.push(c);
      return acc;
    }, [])
    .slice(0, 50);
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

interface UnderlyingContext {
  pctOffLow: number;        // how far above the 20-day low the stock is (%)
  trend: "up" | "flat" | "down";  // price direction over last 5 sessions
  recentBigDrop: boolean;   // true if either of the last 2 sessions had a 1.5%+ drop from prior close
}

/**
 * Fetch 30-day daily bars for the underlying stock and compute:
 *   - pctOffLow: how far above the recent 20-day low the stock trades now
 *   - trend: "up" / "flat" / "down" based on price change over last 5 sessions
 *   - recentBigDrop: true when the stock gap-downed or fell hard recently (last 2 bars)
 *
 * No indicator names are surfaced in the UI — this feeds proprietary signals.
 */
async function fetchUnderlyingContext(symbol: string): Promise<UnderlyingContext | null> {
  const to = new Date();
  const from = new Date(to.getTime() - 30 * 86400000);
  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  const path = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${fromStr}/${toStr}?adjusted=true&sort=asc&limit=35`;

  try {
    const json = (await polygonGet(path)) as {
      results?: Array<{ t: number; c: number }>;
    };
    if (!json.results || json.results.length < 5) return null;

    const closes = json.results.map((b) => b.c);
    const current = closes.at(-1)!;

    // 20-day low (or all available bars if < 20)
    const windowBars = closes.slice(-20);
    const low20d = Math.min(...windowBars);

    // pctOffLow: how much the current price is above the recent low
    const pctOffLow = low20d > 0 ? ((current - low20d) / low20d) * 100 : 0;

    // Trend: compare current close to 5 sessions ago
    const ref5d = closes.at(-6) ?? closes[0]!;
    const change5d = ref5d > 0 ? ((current - ref5d) / ref5d) * 100 : 0;
    const trend: "up" | "flat" | "down" =
      change5d > 1.5 ? "up" : change5d < -1.5 ? "down" : "flat";

    // recentBigDrop: did either of the last 2 sessions drop 1.5%+ from the prior close?
    // This flags the gap-down conditions that crush short-dated options to pennies.
    let recentBigDrop = false;
    for (let i = Math.max(1, closes.length - 2); i < closes.length; i++) {
      const prev = closes[i - 1]!;
      const cur  = closes[i]!;
      if (prev > 0 && ((cur - prev) / prev) * 100 <= -1.5) {
        recentBigDrop = true;
        break;
      }
    }

    return { pctOffLow: Math.round(pctOffLow * 10) / 10, trend, recentBigDrop };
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

    // Fetch underlying stock context once per ticker (shared across all its contracts)
    await sleep(150);
    const underlyingCtx = await fetchUnderlyingContext(symbol).catch(() => null);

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

      // When the snapshot didn't provide a day.close (sentinel -1), use the
      // last bar from the 90-day history as the authoritative current price.
      const currentPrice = contract.currentPrice > 0
        ? contract.currentPrice
        : (history.bars.at(-1)?.close ?? 0);

      if (currentPrice <= 0) continue;

      // Price and liquidity gates — thresholds differ by DTE band:
      //   Yolo     (1-6 DTE):  $0.05 floor — gap-down plays can be penny options
      //   Short-dated (7-13):  $0.25 floor — cheap OTM weekly plays
      //   Standard (14+ DTE):  $1.00 floor — filters near-dead longer-dated options
      const isYolo      = contract.dte >= 1 && contract.dte <= 6;
      const isShortDated = contract.dte >= 7 && contract.dte <= 13;
      const priceFloor  = isYolo ? 0.05 : isShortDated ? 0.25 : 1.00;
      const priceCeiling = 15.00;
      const hasRealPrice = currentPrice >= priceFloor && currentPrice <= priceCeiling;
      // Yolo liquidity: vol≥1 or OI≥5 — SPY/QQQ pennies always qualify; don't over-gate
      // Short-dated liquidity: vol≥5 or OI≥15
      // Standard: vol≥25 or OI≥100
      const isLiquid = isYolo
        ? (contract.dayVolume >= 1 || contract.openInterest >= 5)
        : isShortDated
        ? (contract.dayVolume >= 5 || contract.openInterest >= 15)
        : (contract.dayVolume >= 25 || contract.openInterest >= 100);

      if (!hasRealPrice || !isLiquid) continue;

      const discountPct = ((history.peakPrice - currentPrice) / history.peakPrice) * 100;
      const tier = classifyTier(discountPct, contract.dte);

      if (!tier) continue;

      // Trigger date: first bar after peak where the price dropped to the tier threshold.
      // This is the moment the opportunity would have "fired" on the scanner.
      // Thresholds: yolo/short-dated/weekend=65% of peak, black-friday=40%, black-friday-plus=25%
      const tierMultiplier =
        tier === "black-friday-plus" ? 0.25
        : tier === "black-friday" ? 0.40
        : 0.65; // yolo + short-dated + weekend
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
        currentPrice,
        discountPct: Math.round(discountPct * 10) / 10,
        tier,
        underlyingPrice: contract.underlyingPrice,
        openInterest: contract.openInterest,
        dayVolume: contract.dayVolume,
        dte: contract.dte,
        triggerDate: triggerDate ?? undefined,
        triggerPrice: triggerPrice ?? undefined,
        underlyingPctOffLow: underlyingCtx?.pctOffLow ?? undefined,
        underlyingTrend: underlyingCtx?.trend ?? undefined,
        underlyingRecentDrop: underlyingCtx?.recentBigDrop ?? false,
        isActive: true,
        scannedAt,
      });
    }

    // Dedup: keep best N contracts per tier.
    // Yolo gets 2 slots — users want to see multiple DTE options (e.g. 1DTE vs 5DTE).
    // All other tiers keep 1 (one best per tier per ticker — clean, not noisy).
    const YOLO_MAX_SLOTS = 2;
    const tierBuckets = new Map<string, Array<typeof opportunities[number]>>();
    for (const opp of opportunities) {
      const key = opp.tier as string;
      const bucket = tierBuckets.get(key) ?? [];
      const maxSlots = key === "yolo" ? YOLO_MAX_SLOTS : 1;
      if (bucket.length < maxSlots) {
        bucket.push(opp);
        tierBuckets.set(key, bucket);
      } else {
        // Replace the lowest-discount entry if this one is better
        const minIdx = bucket.reduce(
          (mi, o, i) => ((o.discountPct as number) < (bucket[mi]!.discountPct as number) ? i : mi),
          0
        );
        if ((opp.discountPct as number) > (bucket[minIdx]!.discountPct as number)) {
          bucket[minIdx] = opp;
        }
        tierBuckets.set(key, bucket);
      }
    }
    const dedupedOpportunities = Array.from(tierBuckets.values()).flat();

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
