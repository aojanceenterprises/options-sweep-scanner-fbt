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

export async function fetch30mBars(symbol: string, limit = 150): Promise<RawCandle[]> {
  const to = new Date();
  const from = new Date(to.getTime() - 1000 * 60 * 30 * limit * 2.5);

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

    const bars = json.results.slice(-limit).map((bar) => ({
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

export async function fetchLastQuote(symbol: string): Promise<{ price: number; changePercent: number } | null> {
  try {
    const path = `/v2/aggs/ticker/${encodeURIComponent(symbol)}/prev?adjusted=true`;
    const json = (await polygonGet(path)) as { results?: { c: number; o: number }[] };
    if (!json.results?.length) return null;
    const bar = json.results[0];
    const changePercent = ((bar.c - bar.o) / bar.o) * 100;
    return { price: bar.c, changePercent };
  } catch {
    return null;
  }
}
