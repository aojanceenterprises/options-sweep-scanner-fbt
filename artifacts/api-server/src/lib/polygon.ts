import { logger } from "./logger";

const POLYGON_BASE = "https://api.polygon.io";
const API_KEY = process.env.POLYGON_API_KEY ?? "";

export interface PolygonBar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface RawCandle {
  time: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Exponential backoff with jitter: 0.5s, 1s, 2s, 4s, 8s (capped), + up to 250ms jitter.
function backoffMs(attempt: number): number {
  return Math.min(8000, 500 * 2 ** attempt) + Math.floor(Math.random() * 250);
}

/**
 * Fetch a Polygon endpoint with bounded retry/backoff.
 *
 * IMPORTANT: 429 (rate limit) and 5xx / network errors are TRANSIENT and are retried — they
 * must NEVER be treated as "no data". Only a definitive non-OK response (e.g. 403
 * NOT_AUTHORIZED = plan doesn't cover this date, 404 = no such contract) throws so callers can
 * correctly resolve it as "unavailable". This prevents the backfill from marking a genuinely
 * priceable contract as `unavailable` just because we got rate-limited.
 */
async function polygonGet(path: string, retries = 7): Promise<unknown> {
  const url = `${POLYGON_BASE}${path}${path.includes("?") ? "&" : "?"}apiKey=${API_KEY}`;
  let attempt = 0;
  for (;;) {
    let res: Response;
    try {
      // Per-request timeout: fetch has no default timeout, so a hung socket (common when
      // Polygon is rate-limiting) would otherwise park the caller forever. Abort + retry.
      res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    } catch (err) {
      // Network/transport error or timeout — transient, retry.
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
    logger.error({ status: res.status, path, text }, "Polygon API error");
    throw new Error(`Polygon API ${res.status}: ${text.slice(0, 200)}`);
  }
}

// Returns true if a UTC timestamp falls within regular US market hours (9:30–16:00 ET).
// ET = UTC-5 (EST) or UTC-4 (EDT). We use a simple minute-of-day check after converting.
// Minute-of-day in US Eastern time for a UTC timestamp (DST-aware).
function etMinuteOfDay(ts: number): number {
  // Determine ET offset: EDT (UTC-4) Mar 2nd Sun – Nov 1st Sun, otherwise EST (UTC-5)
  const d = new Date(ts);
  const year = d.getUTCFullYear();
  // Second Sunday of March
  const march = new Date(Date.UTC(year, 2, 1));
  const marchOffset = (7 - march.getUTCDay()) % 7;
  const dstStart = new Date(Date.UTC(year, 2, 1 + marchOffset + 7, 7, 0, 0)); // 2am ET = 7am UTC
  // First Sunday of November
  const nov = new Date(Date.UTC(year, 10, 1));
  const novOffset = (7 - nov.getUTCDay()) % 7;
  const dstEnd = new Date(Date.UTC(year, 10, 1 + novOffset, 6, 0, 0)); // 2am ET = 6am UTC
  const isDST = ts >= dstStart.getTime() && ts < dstEnd.getTime();
  const etOffsetMs = isDST ? -4 * 60 * 60 * 1000 : -5 * 60 * 60 * 1000;
  const etTime = new Date(ts + etOffsetMs);
  return etTime.getUTCHours() * 60 + etTime.getUTCMinutes();
}

function isRegularHours(ts: number): boolean {
  // 9:30 = 570 min, 16:00 = 960 min (bar opens AT 9:30, last 30m bar opens at 15:30)
  const minuteOfDay = etMinuteOfDay(ts);
  return minuteOfDay >= 570 && minuteOfDay < 960;
}

export async function fetch30mBars(symbol: string, limit = 150): Promise<RawCandle[]> {
  const to = new Date();
  // Fetch a wider date range to account for filtering out non-market hours bars.
  // A trading day has ~13 regular-hours 30m bars, so multiply limit by ~2.5 calendar days factor.
  const from = new Date(to.getTime() - 1000 * 60 * 30 * limit * 4);

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  // Delegate to the paginated range fetcher. A single-page fetch silently returned only the
  // FIRST (oldest) page when Polygon paginated the aggregates, serving bars that were days
  // stale — which made live RSI/price/pullback read as a "deep dip" while the ticker was
  // actually near its highs. fetch30mBarsRange follows next_url so the latest bar is included.
  const bars = await fetch30mBarsRange(symbol, fromStr, toStr);
  return bars.slice(-limit);
}

export interface OptionSnapshot {
  strike: number;
  expiry: string;          // YYYY-MM-DD
  midPrice: number;        // best available price: (bid+ask)/2 or day.close
  bid: number;             // 0 if unavailable (after hours / insufficient plan)
  ask: number;             // 0 if unavailable
  delta: number;
  gamma: number;
  theta: number;
  impliedVolatility: number;
  underlyingPrice: number; // real-time from underlying_asset.price
  openInterest: number;
  dayVolume: number;       // day.volume for liquidity context
}

/**
 * Fetch the ATM call snapshot for a ticker from Polygon's options chain.
 * The snapshot gives greeks, IV, day OHLCV, and OI.
 * bid/ask come from a secondary /v3/quotes call on the specific contract ticker
 * (the snapshot itself does not include last_quote on the current plan).
 */
export async function fetchATMOptionSnapshot(
  symbol: string,
  currentPrice: number,
  minDTE = 25,
  maxDTE = 65
): Promise<OptionSnapshot | null> {
  const now = new Date();
  const minDate = new Date(now.getTime() + minDTE * 86400000);
  const maxDate = new Date(now.getTime() + maxDTE * 86400000);
  const fromStr = minDate.toISOString().slice(0, 10);
  const toStr = maxDate.toISOString().slice(0, 10);

  const path = `/v3/snapshot/options/${encodeURIComponent(symbol)}?contract_type=call&expiration_date.gte=${fromStr}&expiration_date.lte=${toStr}&limit=250&order=asc&sort=strike_price`;

  try {
    const json = (await polygonGet(path)) as {
      results?: Array<{
        details: { ticker: string; strike_price: number; expiration_date: string };
        greeks?: { delta?: number; gamma?: number; theta?: number };
        implied_volatility?: number;
        day?: { close?: number; volume?: number; vwap?: number };
        open_interest?: number;
        underlying_asset?: { price?: number };
      }>;
    };

    if (!json.results?.length) {
      logger.warn({ symbol }, "No option snapshots returned from Polygon");
      return null;
    }

    // Filter: need delta, a valid underlying price, and day.close for pricing
    const eligible = json.results.filter(
      (o) =>
        o.greeks?.delta != null &&
        (o.underlying_asset?.price ?? 0) > 0 &&
        (o.day?.close ?? 0) > 0
    );

    if (!eligible.length) {
      logger.warn({ symbol }, "No eligible option snapshots (missing price + greeks)");
      return null;
    }

    // Find the strike closest to current price
    const atm = eligible.reduce((best, curr) => {
      const bd = Math.abs(best.details.strike_price - currentPrice);
      const cd = Math.abs(curr.details.strike_price - currentPrice);
      return cd < bd ? curr : best;
    });

    // Try fetching live bid/ask from the dedicated quotes endpoint
    // This is the correct source — the snapshot itself doesn't carry last_quote
    let bid = 0;
    let ask = 0;
    try {
      const quotePath = `/v3/quotes/${encodeURIComponent(atm.details.ticker)}?limit=1&sort=timestamp&order=desc`;
      const quoteJson = (await polygonGet(quotePath)) as {
        results?: Array<{ ask_price?: number; bid_price?: number }>;
      };
      const q = quoteJson.results?.[0];
      bid = q?.bid_price ?? 0;
      ask = q?.ask_price ?? 0;
      logger.info({ symbol, contract: atm.details.ticker, bid, ask }, "Option quote fetched");
    } catch (qErr) {
      logger.warn({ qErr, symbol }, "Option quotes endpoint unavailable, falling back to day data");
    }

    // Price: prefer bid/ask mid → day.vwap → day.close
    const midPrice =
      bid > 0 && ask > 0
        ? (bid + ask) / 2
        : (atm.day?.vwap ?? atm.day?.close ?? 0);

    return {
      strike: atm.details.strike_price,
      expiry: atm.details.expiration_date,
      midPrice,
      bid,
      ask,
      delta: atm.greeks?.delta ?? 0.5,
      gamma: atm.greeks?.gamma ?? 0,
      theta: atm.greeks?.theta ?? 0,
      impliedVolatility: atm.implied_volatility ?? 0,
      underlyingPrice: atm.underlying_asset?.price ?? currentPrice,
      openInterest: atm.open_interest ?? 0,
      dayVolume: atm.day?.volume ?? 0,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "fetchATMOptionSnapshot failed");
    return null;
  }
}

// ---------------------------------------------------------------------------
// Per-contract REAL option pricing (15-min delayed). The Standard call contract
// is locked (strike/expiry), so we can fetch the EXACT contract's real traded
// price instead of estimating with Black-Scholes:
//   - entry/exit  → historical 30-min bar at the entry/exit time
//   - now (active)→ single-contract snapshot day.close
// ---------------------------------------------------------------------------

/** Build the OCC option ticker, e.g. ("QQQ","2026-07-17","call",720) → "O:QQQ260717C00720000". */
export function buildOptionContractTicker(
  symbol: string,
  expiryISO: string, // YYYY-MM-DD
  type: "call" | "put",
  strike: number
): string {
  const [y, m, d] = expiryISO.split("-");
  if (!y || !m || !d) return "";
  const yymmdd = `${y.slice(2)}${m}${d}`;
  const cp = type === "call" ? "C" : "P";
  const strikeStr = String(Math.round(strike * 1000)).padStart(8, "0");
  return `O:${symbol.toUpperCase()}${yymmdd}${cp}${strikeStr}`;
}

// Polygon's real listed strike ladder is NOT always a uniform $-increment, especially
// for high-priced names (e.g. CAT ~$1000: real strikes can skip $10 levels). Naively
// rounding to the nearest $10/$5 can land on a strike that simply doesn't exist, which
// then 404s "Options contract not found" FOREVER (not transient — every retry re-derives
// the same fabricated strike). This looks up the REAL listed ladder for a given
// symbol+expiry+type and snaps to the closest one that actually trades. The ladder for
// an already-listed expiry is fixed, so a successful lookup is cached indefinitely; a
// failed lookup (network/API hiccup) is not cached, so the next call retries.
const strikeLadderCache = new Map<string, number[]>();

export async function findNearestListedStrike(
  symbol: string,
  expiryISO: string,
  type: "call" | "put",
  targetPrice: number
): Promise<number | null> {
  const cacheKey = `${symbol.toUpperCase()}:${expiryISO}:${type}`;
  let strikes = strikeLadderCache.get(cacheKey);
  if (!strikes) {
    try {
      const json = (await polygonGet(
        `/v3/reference/options/contracts?underlying_ticker=${encodeURIComponent(symbol.toUpperCase())}&expiration_date=${expiryISO}&contract_type=${type}&limit=1000`
      )) as { results?: Array<{ strike_price?: number }> };
      const fetched = (json.results ?? [])
        .map((r) => r.strike_price)
        .filter((s): s is number => typeof s === "number" && s > 0);
      if (fetched.length === 0) return null;
      strikes = fetched;
      strikeLadderCache.set(cacheKey, strikes);
    } catch (err) {
      logger.warn({ err, symbol, expiryISO, type }, "findNearestListedStrike: reference lookup failed");
      return null;
    }
  }
  if (strikes.length === 0) return null;
  let best = strikes[0]!;
  let bestDiff = Math.abs(best - targetPrice);
  for (const s of strikes) {
    const diff = Math.abs(s - targetPrice);
    if (diff < bestDiff) {
      best = s;
      bestDiff = diff;
    }
  }
  return best;
}

export interface OptionContractNow {
  price: number;                 // real current option price (last trade, ~15-min delayed)
  iv: number | null;
  delta: number | null;
  underlyingPrice: number | null;
  openInterest: number | null;
  dayVolume: number | null;
}

const nowCache = new Map<string, { at: number; val: OptionContractNow | null }>();
const NOW_TTL_MS = 60_000;

/** Real CURRENT price for a specific locked contract (single-contract snapshot). Cached 60s. */
export async function fetchOptionContractNow(
  symbol: string,
  contractTicker: string
): Promise<OptionContractNow | null> {
  if (!contractTicker) return null;
  const cached = nowCache.get(contractTicker);
  if (cached && Date.now() - cached.at < NOW_TTL_MS) return cached.val;
  try {
    const json = (await polygonGet(
      `/v3/snapshot/options/${encodeURIComponent(symbol)}/${encodeURIComponent(contractTicker)}`
    )) as {
      results?: {
        day?: { close?: number; vwap?: number; volume?: number };
        implied_volatility?: number;
        greeks?: { delta?: number };
        open_interest?: number;
        underlying_asset?: { price?: number };
      };
    };
    const r = json.results;
    const price = (r?.day?.close ?? 0) > 0 ? r!.day!.close! : (r?.day?.vwap ?? 0);
    const val: OptionContractNow | null =
      price > 0
        ? {
            price,
            iv: r?.implied_volatility ?? null,
            delta: r?.greeks?.delta ?? null,
            underlyingPrice: r?.underlying_asset?.price ?? null,
            openInterest: r?.open_interest ?? null,
            dayVolume: r?.day?.volume ?? null,
          }
        : null;
    nowCache.set(contractTicker, { at: Date.now(), val });
    return val;
  } catch (err) {
    logger.warn({ err, contractTicker }, "fetchOptionContractNow failed");
    return null;
  }
}

// A REAL historical price is immutable once the day is over, so it's cached forever.
// A `null` (no price) is NOT — it's often a transient throttle/timeout, and caching it
// permanently would poison the contract for the life of the process (the live server
// would serve a stale "unavailable" forever and never recover). So nulls are cached only
// briefly, letting the next lazy-lock / backfill re-attempt and self-heal.
const HIST_NULL_TTL_MS = 10 * 60 * 1000;
const histCache = new Map<string, { price: number | null; ts: number }>();

/**
 * Real HISTORICAL price for a specific contract at a given moment (entry or exit).
 * Fetches 30-min option bars for that calendar date and returns the bar covering
 * `at` (open of the matching bar). Falls back to the daily close. Immutable once the
 * day is over, so cached forever.
 */
export async function fetchOptionContractPriceOn(
  contractTicker: string,
  at: Date
): Promise<number | null> {
  if (!contractTicker) return null;
  const dateISO = at.toISOString().slice(0, 10);
  const key = `${contractTicker}@${dateISO}@${Math.round(at.getTime() / (30 * 60000))}`;
  const cached = histCache.get(key);
  if (cached && (cached.price != null || Date.now() - cached.ts < HIST_NULL_TTL_MS)) {
    return cached.price;
  }

  let price: number | null = null;
  try {
    const json = (await polygonGet(
      `/v2/aggs/ticker/${encodeURIComponent(contractTicker)}/range/30/minute/${dateISO}/${dateISO}?adjusted=true&sort=asc&limit=50`
    )) as { results?: Array<{ t: number; o: number; c: number; vw?: number }> };
    const bars = json.results ?? [];
    if (bars.length) {
      // Bar covering `at`: the latest bar whose open time is <= at. If `at` PRECEDES the
      // first bar of the day (a gap-up / pre-market exit — options don't trade pre-market),
      // fall FORWARD to the first real session bar (bars[0]). This is the deliberate
      // "~15-min delay" for gap exits: take the first REAL option print of the session
      // rather than reporting no price (this is how META's gap-up locked a real $69.15).
      // Still 100% real Polygon data — never an estimate.
      const target = at.getTime();
      let best = bars[0];
      for (const b of bars) {
        if (b.t <= target) best = b;
        else break;
      }
      price = best.o > 0 ? best.o : (best.vw ?? best.c ?? null);
    }
  } catch (err) {
    logger.warn({ err, contractTicker, dateISO }, "fetchOptionContractPriceOn (30m) failed");
  }

  if (price == null) {
    // Daily fallback
    try {
      const json = (await polygonGet(
        `/v2/aggs/ticker/${encodeURIComponent(contractTicker)}/range/1/day/${dateISO}/${dateISO}?adjusted=true`
      )) as { results?: Array<{ o: number; c: number; vw?: number }> };
      const b = json.results?.[0];
      if (b) price = b.o > 0 ? b.o : (b.vw ?? b.c ?? null);
    } catch (err) {
      logger.warn({ err, contractTicker, dateISO }, "fetchOptionContractPriceOn (1d) failed");
    }
  }

  const rounded = price != null && price > 0 ? parseFloat(price.toFixed(2)) : null;
  histCache.set(key, { price: rounded, ts: Date.now() });
  return rounded;
}

/**
 * Fetch all 30-min bars for a symbol within an explicit date range.
 * Used by the historical backtest seeder.
 *
 * Polygon caps each aggregates response at ~5000 rows (often fewer, ~2k for 30m bars)
 * regardless of the `limit` param, so a multi-month/year range MUST be paginated by
 * following `next_url`. Without this we'd silently only get the first ~3 months.
 */
export async function fetch30mBarsRange(
  symbol: string,
  fromDate: string, // YYYY-MM-DD
  toDate: string,   // YYYY-MM-DD
  opts: { strict?: boolean } = {},
): Promise<RawCandle[]> {
  // strict: bulk-historical callers (optimizer, DB seeder) MUST fail loud on any
  // pagination interruption rather than silently seeding a truncated range. Live
  // callers (interactive simulator, exit scanner) leave it off and degrade gracefully.
  const strict = opts.strict ?? false;
  const all: PolygonBar[] = [];
  let nextUrl: string | null =
    `${POLYGON_BASE}/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/30/minute/${fromDate}/${toDate}?adjusted=true&sort=asc&limit=50000`;

  let pages = 0;
  const MAX_PAGES = 100; // safety guard (~25 years of 30m bars)

  try {
    while (nextUrl && pages < MAX_PAGES) {
      pages++;
      const url = `${nextUrl}${nextUrl.includes("?") ? "&" : "?"}apiKey=${API_KEY}`;

      // Each page gets a hard timeout — a stalled socket must not block the whole run.
      // undici can stall mid-body, so we fail fast and retry rather than waiting long.
      const fetchPage = () => fetch(url, { signal: AbortSignal.timeout(12_000), keepalive: false });
      let res: Response | null = null;
      for (let attempt = 0; attempt < 4 && !res; attempt++) {
        try {
          res = await fetchPage();
        } catch {
          await new Promise((r) => setTimeout(r, 1_500));
        }
      }
      if (!res) {
        logger.error({ symbol, page: pages }, "Polygon page failed after retries");
        if (strict) throw new Error(`Polygon page ${pages} failed after retries for ${symbol} — range incomplete`);
        break;
      }
      // Light backoff on rate limit (429), retry once after a pause.
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 12_000));
        res = await fetchPage();
      }
      if (!res.ok) {
        const text = await res.text();
        logger.error({ status: res.status, symbol, text: text.slice(0, 200) }, "Polygon range fetch error");
        if (strict) throw new Error(`Polygon range fetch error ${res.status} for ${symbol} — range incomplete`);
        break;
      }

      const json = (await res.json()) as {
        results?: PolygonBar[];
        next_url?: string;
        status?: string;
      };

      if (json.results?.length) all.push(...json.results);
      nextUrl = json.next_url ?? null;
    }

    // Hit the page cap with more pages still pending — the range is truncated.
    if (strict && nextUrl && pages >= MAX_PAGES) {
      throw new Error(`Polygon pagination hit MAX_PAGES (${MAX_PAGES}) for ${symbol} — range incomplete`);
    }

    if (all.length === 0) {
      logger.warn({ symbol, fromDate, toDate }, "No Polygon bars returned for range");
      if (strict) throw new Error(`No Polygon bars returned for ${symbol} ${fromDate}..${toDate}`);
      return [];
    }

    return all
      .filter((bar) => isRegularHours(bar.t))
      .map((bar) => ({
        time: new Date(bar.t),
        open: bar.o,
        high: bar.h,
        low: bar.l,
        close: bar.c,
        volume: bar.v,
      }));
  } catch (err) {
    logger.error({ err, symbol, fromDate, toDate }, "Failed to fetch ranged bars from Polygon");
    if (strict) throw err;
    return [];
  }
}

export async function fetch15mBars(symbol: string, limit = 200): Promise<RawCandle[]> {
  const to = new Date();
  // 15-min bars: a regular session has ~26 bars/day. Fetch ~4× the needed calendar range
  // to account for weekends/holidays when filtering to regular hours.
  const from = new Date(to.getTime() - 1000 * 60 * 15 * limit * 4);
  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);
  // limit=50000 (not 5000): Polygon paginates 30/15m aggregates at a low page size when
  // `limit` is small and returns only the FIRST (oldest) page, which silently serves stale
  // bars. A high limit returns the whole bounded range in one page → freshest bars included.
  const path = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/15/minute/${fromStr}/${toStr}?adjusted=true&sort=asc&limit=50000`;

  try {
    const json = (await polygonGet(path)) as { results?: PolygonBar[] };
    if (!json.results?.length) {
      logger.warn({ symbol }, "No Polygon 15m bars returned");
      return [];
    }
    const regularBars = json.results.filter((bar) => isRegularHours(bar.t));
    return regularBars.slice(-limit).map((bar) => ({
      time: new Date(bar.t),
      open: bar.o,
      high: bar.h,
      low: bar.l,
      close: bar.c,
      volume: bar.v,
    }));
  } catch (err) {
    logger.error({ err, symbol }, "Failed to fetch 15m bars from Polygon");
    return [];
  }
}

/**
 * Fetch bars for a symbol within an explicit date range at an arbitrary granularity.
 * Used by the ticker-detail "full trade" chart, which scales bar size to the trade span
 * (15m for recent trades → daily for very old ones) so the entry candle is always in view.
 *
 * Single-page fetch (limit=50000) — the bounded spans here never exceed Polygon's page cap.
 * Session filter is granularity-aware: minute bars use 9:30–16:00 ET; hourly bars also keep
 * the 9:00 ET bucket that contains the market open (otherwise the opening session bar is lost);
 * daily bars are kept as-is (their timestamps land at midnight ET).
 */
export async function fetchBarsRange(
  symbol: string,
  multiplier: number,
  timespan: "minute" | "hour" | "day",
  fromDate: string, // YYYY-MM-DD
  toDate: string,   // YYYY-MM-DD
): Promise<RawCandle[]> {
  const path = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/${multiplier}/${timespan}/${fromDate}/${toDate}?adjusted=true&sort=asc&limit=50000`;

  try {
    const json = (await polygonGet(path)) as { results?: PolygonBar[] };
    if (!json.results?.length) {
      logger.warn({ symbol, multiplier, timespan }, "No Polygon bars returned for range");
      return [];
    }
    const bars =
      timespan === "day"
        ? json.results
        : json.results.filter((bar) => {
            const m = etMinuteOfDay(bar.t);
            const lower = timespan === "hour" ? 540 : 570; // hourly keeps the 9:00 ET open bucket
            return m >= lower && m < 960;
          });
    return bars.map((bar) => ({
      time: new Date(bar.t),
      open: bar.o,
      high: bar.h,
      low: bar.l,
      close: bar.c,
      volume: bar.v,
    }));
  } catch (err) {
    logger.error({ err, symbol, multiplier, timespan }, "Failed to fetch ranged bars from Polygon");
    return [];
  }
}

export interface LastQuote {
  price: number;
  changePercent: number;
  dayHigh: number;  // intraday high — used for TP-hit detection
  dayLow: number;   // intraday low  — used for SL-hit detection
  hasLiveTrade: boolean; // true once the regular session has a real trade (not just a stale prevDay fallback)
}

/**
 * Fetch current open interest for a specific set of option contracts.
 *
 * Strategy:
 *   1. Batch-fetch via the chain snapshot with `ticker.any_of` (one call per symbol).
 *   2. For any contracts not returned (expired on reconciliation day, delisted, etc.),
 *      fall back to the single-contract snapshot endpoint.
 *   3. If neither source returns a result the contract is unmeasurable → returns null.
 *
 * A returned value of 0 (number) means Polygon found the contract and OI is genuinely zero.
 * null means Polygon has no record of the contract at all.
 *
 * Never throws — individual failures resolve to null (unmeasurable) so the caller
 * can mark those orders as unmeasurable rather than crashing the reconciliation run.
 */
export async function fetchContractOI(
  symbol: string,
  contractTickers: string[],
): Promise<Map<string, number | null>> {
  const result = new Map<string, number | null>();
  const unique = [...new Set(contractTickers)];
  if (unique.length === 0) return result;

  // ── 1. Chain snapshot batch (ticker.any_of limits results to exactly our contracts) ──
  try {
    const tickerFilter = unique.join(",");
    const json = (await polygonGet(
      `/v3/snapshot/options/${encodeURIComponent(symbol)}?ticker.any_of=${encodeURIComponent(tickerFilter)}&limit=250&sort=expiration_date&order=asc`,
    )) as {
      results?: Array<{
        details?: { ticker?: string };
        open_interest?: number;
      }>;
    };
    for (const r of json.results ?? []) {
      const ticker = r.details?.ticker;
      if (ticker) result.set(ticker, r.open_interest ?? 0);
    }
  } catch (err) {
    logger.warn({ err, symbol }, "fetchContractOI: chain snapshot failed");
  }

  // ── 2. Individual snapshot fallback for any not returned by the chain ──
  // Expired contracts (e.g. on their expiration day) won't appear in the chain
  // snapshot but ARE accessible via the individual contract endpoint.
  const missing = unique.filter((t) => !result.has(t));
  await Promise.all(
    missing.map(async (ticker) => {
      try {
        const json = (await polygonGet(
          `/v3/snapshot/options/${encodeURIComponent(symbol)}/${encodeURIComponent(ticker)}`,
        )) as {
          results?: { open_interest?: number };
          status?: string;
        };
        if (json.results != null) {
          // Contract found — record OI (may be 0)
          result.set(ticker, json.results.open_interest ?? 0);
        } else {
          result.set(ticker, null);
        }
      } catch {
        // 404 or other definitive error → genuinely unmeasurable
        result.set(ticker, null);
      }
    }),
  );

  // ── 3. Anything still absent → unmeasurable ──
  for (const ticker of unique) {
    if (!result.has(ticker)) result.set(ticker, null);
  }

  return result;
}

export async function fetchLastQuote(symbol: string): Promise<LastQuote | null> {
  try {
    // Snapshot endpoint: returns lastTrade (most recent trade price) + today's OHLC + % change.
    const path = `/v2/snapshot/locale/us/markets/stocks/tickers/${encodeURIComponent(symbol)}`;
    const json = (await polygonGet(path)) as {
      ticker?: {
        lastTrade?: { p?: number };
        day?: { c?: number; h?: number; l?: number };
        prevDay?: { c?: number };
        todaysChangePerc?: number;
      };
    };
    const t = json.ticker;
    if (!t) return null;
    // Prefer last trade price, fall back to today's close, then prev day close
    const price = t.lastTrade?.p ?? t.day?.c ?? t.prevDay?.c;
    if (!price) return null;
    // hasLiveTrade: did the regular session actually trade yet? Before the open
    // (and in the first moments after it) Polygon has no lastTrade and `day` is all
    // zeros, so `price` falls back to the STALE prevDay close. Exit (TP/SL) decisions
    // must never be made off a stale price, so consumers gate on this flag.
    const hasLiveTrade = (t.lastTrade?.p ?? 0) > 0 || (t.day?.c ?? 0) > 0;
    const changePercent = t.todaysChangePerc ?? 0;
    // dayHigh/dayLow drive TP/SL detection in the exit scanner. Polygon's snapshot
    // `day` object reports 0 for o/h/l/c until the first consolidated trade of the
    // regular session — i.e. right at/just after the 9:30 ET open, which is exactly
    // when the first auto-scan of the day runs. A 0 low is NOT a real intraday low,
    // but `?? price` does not catch 0 (nullish coalescing only guards null/undefined),
    // so dayLow became 0 and `0 <= stopLoss` falsely stopped out EVERY active signal
    // at the open (booking each at exactly -stopLossPct with no real price hit).
    // Guard on `> 0` and fall back to the last trade price when the day range is
    // not populated yet — `price` is the live last trade, so it can only trip a stop
    // if the price genuinely sits at/below it.
    const rawHigh = t.day?.h ?? 0;
    const rawLow = t.day?.l ?? 0;
    const dayHigh = rawHigh > 0 ? rawHigh : price;
    const dayLow = rawLow > 0 ? rawLow : price;
    return { price, changePercent, dayHigh, dayLow, hasLiveTrade };
  } catch {
    return null;
  }
}
