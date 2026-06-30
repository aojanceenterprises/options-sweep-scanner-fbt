import { logger } from "./logger";

// ---------------------------------------------------------------------------
// Yahoo Finance option-price fallback.
//
// Yahoo only serves the CURRENT option chain (live, ~15-min delayed) — it has NO
// historical option data. So this is a valid fallback ONLY for the "now" price of
// an ACTIVE trade (and for the entry of a brand-new signal firing right now, when
// now ≈ entry). It must NEVER be used to price a historical entry/exit — that
// would invent a wrong number. Callers gate Yahoo to live/recent moments.
//
// Returns a REAL last-traded (or mid) price, or null. Never an estimate.
// ---------------------------------------------------------------------------

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

interface YahooContract {
  strike?: number;
  lastPrice?: number;
  bid?: number;
  ask?: number;
}

interface YahooChainResult {
  expirationDates?: number[];
  options?: { expirationDate?: number; calls?: YahooContract[]; puts?: YahooContract[] }[];
}

const chainCache = new Map<string, { at: number; result: YahooChainResult | null }>();
const CHAIN_TTL_MS = 60_000;
// A null result is usually a transient auth/network failure, so cache it only briefly —
// otherwise one blip would suppress the fallback for a priceable contract for a full minute.
const CHAIN_NULL_TTL_MS = 8_000;

// Yahoo's v7 endpoints require a session cookie + matching "crumb" token. We fetch
// both once and reuse them, refreshing on expiry or a 401.
let auth: { cookie: string; crumb: string; at: number } | null = null;
const AUTH_TTL_MS = 30 * 60 * 1000;

async function getAuth(force = false): Promise<{ cookie: string; crumb: string } | null> {
  if (!force && auth && Date.now() - auth.at < AUTH_TTL_MS) return auth;
  try {
    // fc.yahoo.com is a lightweight endpoint that still sets the session cookie
    // (it returns 404 — that's expected; we only want the Set-Cookie). The full
    // quote HTML page overflows undici's header limit, so we avoid it.
    const r1 = await fetch("https://fc.yahoo.com", {
      headers: { "User-Agent": UA, Accept: "text/html" },
      signal: AbortSignal.timeout(10_000),
    });
    const cookie = (r1.headers.getSetCookie?.() ?? [])
      .map((c) => c.split(";")[0])
      .filter(Boolean)
      .join("; ");
    if (!cookie) return null;

    const r2 = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", {
      headers: { "User-Agent": UA, Accept: "text/plain", Cookie: cookie },
      signal: AbortSignal.timeout(10_000),
    });
    const crumb = (await r2.text()).trim();
    if (!crumb || crumb.includes("<") || crumb.length > 64) return null;

    auth = { cookie, crumb, at: Date.now() };
    return auth;
  } catch (err) {
    logger.warn({ err }, "yahoo auth (cookie/crumb) failed");
    return null;
  }
}

async function yahooGet(url: string, retried = false): Promise<YahooChainResult | null> {
  const a = await getAuth(retried);
  if (!a) return null;
  const sep = url.includes("?") ? "&" : "?";
  const res = await fetch(`${url}${sep}crumb=${encodeURIComponent(a.crumb)}`, {
    headers: { "User-Agent": UA, Accept: "application/json", Cookie: a.cookie },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401 && !retried) {
    // Stale cookie/crumb → refresh once and retry.
    return yahooGet(url, true);
  }
  if (!res.ok) {
    logger.warn({ status: res.status, url }, "yahoo option chain non-OK");
    return null;
  }
  const json = (await res.json()) as { optionChain?: { result?: YahooChainResult[] } };
  return json.optionChain?.result?.[0] ?? null;
}

// Unix seconds (UTC midnight) for a YYYY-MM-DD expiry, used to compare/select expirations.
function expiryUnixUTC(expiryISO: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiryISO);
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 1000);
}

function sameUTCDate(unixA: number, unixB: number): boolean {
  const a = new Date(unixA * 1000);
  const b = new Date(unixB * 1000);
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function pickPrice(c: YahooContract): number | null {
  if ((c.lastPrice ?? 0) > 0) return c.lastPrice!;
  if ((c.bid ?? 0) > 0 && (c.ask ?? 0) > 0) return (c.bid! + c.ask!) / 2;
  return null;
}

/**
 * Fetch the REAL current price of a specific CALL contract from Yahoo Finance.
 * Returns null if Yahoo doesn't list the contract (so the caller can fall through
 * to "unavailable"). Live/current price only — never use for historical pricing.
 */
export async function fetchYahooOptionNow(
  symbol: string,
  expiryISO: string,
  strike: number,
  optionType: "call" | "put" = "call"
): Promise<number | null> {
  const target = expiryUnixUTC(expiryISO);
  if (target == null || !(strike > 0)) return null;

  try {
    const cacheKey = `${symbol}:${expiryISO}`;
    let chain: YahooChainResult | null;
    const cached = chainCache.get(cacheKey);
    const ttl = cached?.result ? CHAIN_TTL_MS : CHAIN_NULL_TTL_MS;
    if (cached && Date.now() - cached.at < ttl) {
      chain = cached.result;
    } else {
      const base = `https://query1.finance.yahoo.com/v7/finance/options/${encodeURIComponent(symbol)}`;
      // First call (no date) returns the nearest expiry + the full expirationDates list.
      const first = await yahooGet(base);
      let result = first;
      const returnedExp = first?.options?.[0]?.expirationDate;
      // If the nearest expiry isn't the one we want, find the exact match and refetch it.
      if (first && (returnedExp == null || !sameUTCDate(returnedExp, target))) {
        const match = (first.expirationDates ?? []).find((u) => sameUTCDate(u, target));
        if (match != null) result = await yahooGet(`${base}?date=${match}`);
        else result = null; // Yahoo doesn't list this expiry → no real price.
      }
      chain = result;
      chainCache.set(cacheKey, { at: Date.now(), result });
    }

    const list = optionType === "call" ? chain?.options?.[0]?.calls : chain?.options?.[0]?.puts;
    if (!list) return null;
    const contract = list.find((c) => c.strike != null && Math.abs(c.strike - strike) < 0.001);
    if (!contract) return null;
    const price = pickPrice(contract);
    return price != null && price > 0 ? parseFloat(price.toFixed(2)) : null;
  } catch (err) {
    logger.warn({ err, symbol, expiryISO, strike }, "fetchYahooOptionNow failed");
    return null;
  }
}
