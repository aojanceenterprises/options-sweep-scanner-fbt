/**
 * Polygon v3/trades client for options contracts.
 *
 * Fetches all tick-level prints for a given contract on a specific trading date.
 * Handles pagination via next_url (same domain — no rewrite needed).
 * Results are returned in ascending sip_timestamp order.
 *
 * NOTE: sip_timestamp is a nanosecond-epoch integer. At ~1.8×10^18 ns it exceeds
 * JS Number.MAX_SAFE_INTEGER, so the last ~200 ns of precision are lost in
 * JSON.parse. For burst clustering (thresholds ≥ 2s = 2×10^9 ns) and ms display
 * this is completely irrelevant, so we treat them as ordinary numbers.
 */

import { logger } from "./logger";

const POLYGON_BASE = "https://api.polygon.io";
const API_KEY      = process.env.POLYGON_API_KEY ?? "";

const PAGE_LIMIT = 1_000; // Polygon max per request
const MAX_PAGES  = 50;    // cap at 50k prints per contract per day (more than enough)

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface PrintRecord {
  sip_timestamp: number;  // nanoseconds since epoch
  size: number;
  price: number;
  exchange: number;
  conditions: number[];   // OPRA condition codes (integers — semantics TBD)
  sequence_number: number;
}

async function doFetch(url: string): Promise<{ results?: PrintRecord[]; next_url?: string; status?: string }> {
  const fullUrl = url.startsWith("http")
    ? url.includes("apiKey=") ? url : `${url}&apiKey=${API_KEY}`
    : `${POLYGON_BASE}${url}${url.includes("?") ? "&" : "?"}apiKey=${API_KEY}`;

  let attempt = 0;
  for (;;) {
    let res: Response;
    try {
      res = await fetch(fullUrl, { signal: AbortSignal.timeout(15_000) });
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(500 * 2 ** attempt++);
      continue;
    }
    if (res.ok) return res.json() as Promise<{ results?: PrintRecord[]; next_url?: string; status?: string }>;
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await sleep(res.status === 429 ? 8_000 : 500 * 2 ** attempt);
      attempt++;
      continue;
    }
    const text = await res.text();
    throw new Error(`Polygon trades ${res.status}: ${text.slice(0, 200)}`);
  }
}

export interface FetchTradesResult {
  prints: PrintRecord[];
  /** True when MAX_PAGES was hit and the response was cut short.
   *  Any stats derived from these prints (blockPct, RETAIL_DISTRIBUTED) are
   *  incomplete and must not be presented as whole-day facts. */
  truncated: boolean;
}

/**
 * Fetch all prints for `contractTicker` on `dateISO` (YYYY-MM-DD).
 * Returns empty prints array if the contract has no trades that day or the
 * request is not authorized.
 *
 * Sort is ascending (oldest → newest) so that if MAX_PAGES is hit, the
 * truncation removes the END of the day, not the morning sweep. A sweep
 * missing its tail is less harmful than a sweep missing its head.
 */
export async function fetchTrades(
  contractTicker: string,
  dateISO: string,
): Promise<FetchTradesResult> {
  const all: PrintRecord[] = [];

  let url: string =
    `/v3/trades/${encodeURIComponent(contractTicker)}` +
    `?timestamp.gte=${dateISO}&timestamp.lte=${dateISO}` +
    `&order=asc&sort=timestamp&limit=${PAGE_LIMIT}`;

  let pages = 0;
  let hitCap = false;

  while (url && pages < MAX_PAGES) {
    try {
      const json = await doFetch(url);
      all.push(...(json.results ?? []));
      url = json.next_url ?? "";
      pages++;
    } catch (err) {
      logger.warn({ err, contractTicker, dateISO, pages }, "trades-client: fetch error, stopping pagination");
      break;
    }
  }

  // If next_url was still set when we stopped, we hit the page cap
  if (pages >= MAX_PAGES && url) {
    hitCap = true;
    logger.warn({ contractTicker, dateISO, prints: all.length }, "trades-client: hit page cap — prints truncated");
  }

  logger.debug({ contractTicker, dateISO, prints: all.length, pages, truncated: hitCap }, "trades-client: complete");
  return { prints: all, truncated: hitCap };
}
