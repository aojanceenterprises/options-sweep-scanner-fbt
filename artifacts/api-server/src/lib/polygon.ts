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

async function polygonGet(path: string): Promise<unknown> {
  const url = `${POLYGON_BASE}${path}${path.includes("?") ? "&" : "?"}apiKey=${API_KEY}`;
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    logger.error({ status: res.status, path, text }, "Polygon API error");
    throw new Error(`Polygon API ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

// Returns true if a UTC timestamp falls within regular US market hours (9:30–16:00 ET).
// ET = UTC-5 (EST) or UTC-4 (EDT). We use a simple minute-of-day check after converting.
function isRegularHours(ts: number): boolean {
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
  const minuteOfDay = etTime.getUTCHours() * 60 + etTime.getUTCMinutes();
  // 9:30 = 570 min, 16:00 = 960 min (bar opens AT 9:30, last 30m bar opens at 15:30)
  return minuteOfDay >= 570 && minuteOfDay < 960;
}

export async function fetch30mBars(symbol: string, limit = 150): Promise<RawCandle[]> {
  const to = new Date();
  // Fetch a wider date range to account for filtering out non-market hours bars.
  // A trading day has ~13 regular-hours 30m bars, so multiply limit by ~2.5 calendar days factor.
  const from = new Date(to.getTime() - 1000 * 60 * 30 * limit * 4);

  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);

  const path = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/30/minute/${fromStr}/${toStr}?adjusted=true&sort=asc&limit=5000`;

  try {
    const data = polygonGet(path) as Promise<{ results?: PolygonBar[]; status?: string }>;
    const json = await data;

    if (!json.results || json.results.length === 0) {
      logger.warn({ symbol }, "No Polygon bars returned");
      return [];
    }

    // Filter to regular market hours only (9:30–16:00 ET) — options trades require this window.
    const regularBars = json.results.filter((bar) => isRegularHours(bar.t));

    const bars = regularBars.slice(-limit).map((bar) => ({
      time: new Date(bar.t),
      open: bar.o,
      high: bar.h,
      low: bar.l,
      close: bar.c,
      volume: bar.v,
    }));

    return bars;
  } catch (err) {
    logger.error({ err, symbol }, "Failed to fetch bars from Polygon");
    return [];
  }
}

export interface OptionSnapshot {
  strike: number;
  expiry: string;          // YYYY-MM-DD
  midPrice: number;        // (bid + ask) / 2 — 15-min delayed
  bid: number;
  ask: number;
  delta: number;           // real-time Greek
  theta: number;           // real-time Greek (negative = decay per day)
  impliedVolatility: number;
  underlyingPrice: number; // stock price inside the snapshot (15-min delayed)
  openInterest: number;
}

/**
 * Fetch the ATM call snapshot for a ticker from Polygon's options chain.
 * Requires Options Starter plan (15-min delayed prices + real-time Greeks).
 * Returns the strike closest to currentPrice with 25-60 DTE.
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
        details: { strike_price: number; expiration_date: string };
        greeks?: { delta?: number; theta?: number; gamma?: number };
        implied_volatility?: number;
        last_quote?: { bid?: number; ask?: number; midpoint?: number };
        day?: { close?: number };
        open_interest?: number;
        underlying_asset?: { price?: number };
      }>;
    };

    if (!json.results?.length) {
      logger.warn({ symbol }, "No option snapshots returned from Polygon");
      return null;
    }

    // Filter: need delta, a valid underlying price, and at least one price source
    // (last_quote bid/ask for liquid options, or day.close as fallback)
    const eligible = json.results.filter(
      (o) =>
        o.greeks?.delta != null &&
        (o.underlying_asset?.price ?? 0) > 0 &&
        ((o.last_quote?.bid ?? 0) > 0 || (o.day?.close ?? 0) > 0)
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

    // Prefer live bid/ask mid; fall back to last_quote midpoint, then day close
    const bid = atm.last_quote?.bid ?? 0;
    const ask = atm.last_quote?.ask ?? 0;
    const midPrice =
      bid > 0 && ask > 0
        ? (bid + ask) / 2
        : (atm.last_quote?.midpoint ?? atm.day?.close ?? 0);

    return {
      strike: atm.details.strike_price,
      expiry: atm.details.expiration_date,
      midPrice,
      bid,
      ask,
      delta: atm.greeks?.delta ?? 0.5,
      theta: atm.greeks?.theta ?? 0,
      impliedVolatility: atm.implied_volatility ?? 0,
      underlyingPrice: atm.underlying_asset?.price ?? currentPrice,
      openInterest: atm.open_interest ?? 0,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "fetchATMOptionSnapshot failed");
    return null;
  }
}

export async function fetchLastQuote(symbol: string): Promise<{ price: number; changePercent: number } | null> {
  try {
    // Snapshot endpoint: returns lastTrade (most recent trade price) + today's % change.
    // This is current — unlike /prev which returns yesterday's close.
    const path = `/v2/snapshot/locale/us/markets/stocks/tickers/${encodeURIComponent(symbol)}`;
    const json = (await polygonGet(path)) as {
      ticker?: {
        lastTrade?: { p?: number };
        day?: { c?: number };
        prevDay?: { c?: number };
        todaysChangePerc?: number;
      };
    };
    const t = json.ticker;
    if (!t) return null;
    // Prefer last trade price, fall back to today's close, then prev day close
    const price = t.lastTrade?.p ?? t.day?.c ?? t.prevDay?.c;
    if (!price) return null;
    const changePercent = t.todaysChangePerc ?? 0;
    return { price, changePercent };
  } catch {
    return null;
  }
}
