import { randomUUID } from "crypto";
import { and, eq, gte, desc } from "drizzle-orm";
import { db, alertsTable } from "@workspace/db";
import type { Logger } from "pino";
import { fetchLastQuote } from "./polygon";
import { generateMoveReason } from "./gemini";
import { WATCHLIST } from "./tickers";

// Sector ETFs we watch for context — kept in sync with the sector-overview route's
// SECTOR_ETFS list (duplicated here rather than shared to avoid a route->lib import).
export const SECTOR_ETFS = [
  { symbol: "SPY", name: "S&P 500" },
  { symbol: "QQQ", name: "Nasdaq 100" },
  { symbol: "IWM", name: "Small Caps" },
  { symbol: "DIA", name: "Dow 30" },
  { symbol: "XLK", name: "Technology" },
  { symbol: "XLF", name: "Financials" },
  { symbol: "XLE", name: "Energy" },
  { symbol: "XLY", name: "Cons. Discret." },
  { symbol: "XLP", name: "Cons. Staples" },
  { symbol: "XLV", name: "Healthcare" },
  { symbol: "XLC", name: "Comm. Services" },
  { symbol: "XLI", name: "Industrials" },
  { symbol: "XLB", name: "Materials" },
  { symbol: "XLU", name: "Utilities" },
  { symbol: "XLRE", name: "Real Estate" },
  { symbol: "GLD", name: "Gold/Metals" },
  { symbol: "SLV", name: "Silver" },
  { symbol: "USO", name: "Crude Oil" },
  { symbol: "SMH", name: "Semiconductors" },
  { symbol: "KRE", name: "Regional Banks" },
  { symbol: "ARKK", name: "Innovation/ARK" },
  { symbol: "ITB", name: "Homebuilders" },
  { symbol: "JETS", name: "Airlines" },
  { symbol: "XOP", name: "Oil & Gas Explor." },
  { symbol: "IYT", name: "Transports" },
  { symbol: "TAN", name: "Solar" },
  { symbol: "NASA", name: "Space Innovators" },
  { symbol: "UFO", name: "Space (Satellites)" },
];

// Matches the existing client-side "🚀 Big move" toast threshold in use-live-alerts.ts —
// keep in lockstep so the persisted feed and the live toast agree on what counts as "big".
const MOVER_THRESHOLD_PCT = 5;
// Sector ETFs are inherently lower-volatility baskets — a 3% day is already a big deal.
const SECTOR_THRESHOLD_PCT = 3;

/**
 * Detects tickers/sector ETFs with a big same-day move and records them to the
 * `alerts` table (with a short Gemini "why" reason) so they persist for an Alerts
 * tab — unlike the ephemeral client-side toast, which only fires live for whoever
 * happens to have a tab open. Dedupes per symbol per UTC calendar day so a ticker
 * that's been up 6% all day doesn't spam a new row every scan cycle.
 * Best-effort: any failure here must never affect signal scanning/close logic.
 */
export async function detectAndRecordAlerts(log: Logger): Promise<void> {
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const existingToday = await db
    .select({ symbol: alertsTable.symbol })
    .from(alertsTable)
    .where(gte(alertsTable.createdAt, todayStart));
  const alertedToday = new Set(existingToday.map((r) => r.symbol));

  const candidates: { symbol: string; name: string | null; kind: "mover" | "sector"; changePercent: number; price: number }[] = [];

  await Promise.allSettled(
    WATCHLIST.map(async (symbol) => {
      if (alertedToday.has(symbol)) return;
      const quote = await fetchLastQuote(symbol);
      if (!quote || Math.abs(quote.changePercent) < MOVER_THRESHOLD_PCT) return;
      candidates.push({ symbol, name: null, kind: "mover", changePercent: quote.changePercent, price: quote.price });
    })
  );

  await Promise.allSettled(
    SECTOR_ETFS.map(async ({ symbol, name }) => {
      if (alertedToday.has(symbol)) return;
      const quote = await fetchLastQuote(symbol);
      if (!quote || Math.abs(quote.changePercent) < SECTOR_THRESHOLD_PCT) return;
      candidates.push({ symbol, name, kind: "sector", changePercent: quote.changePercent, price: quote.price });
    })
  );

  for (const c of candidates) {
    try {
      const reason = await generateMoveReason(c.symbol, c.changePercent, c.kind === "sector");
      await db.insert(alertsTable).values({
        id: `${c.symbol}_${Date.now()}_${randomUUID().slice(0, 8)}`,
        kind: c.kind,
        symbol: c.symbol,
        name: c.name,
        changePercent: c.changePercent,
        price: c.price,
        reason,
      });
      log.info({ symbol: c.symbol, changePercent: c.changePercent, kind: c.kind }, "Recorded move alert");
    } catch (err) {
      log.warn({ err, symbol: c.symbol }, "Failed to record move alert (non-fatal)");
    }
  }
}

/**
 * Records a fresh trade entry (setup just fired) to the persisted alerts feed, so it
 * shows up alongside big-move alerts instead of only the ephemeral toast/Telegram ping.
 * Best-effort: never throws — a failure here must not affect signal scanning.
 */
export async function recordEntryAlert(
  log: Logger,
  params: { symbol: string; price: number; signalType: "big" | "little" | null; tierName: string | null }
): Promise<void> {
  try {
    const label = params.signalType === "little" ? "Little Dipper" : "Big Dipper";
    await db.insert(alertsTable).values({
      id: `${params.symbol}_entry_${Date.now()}_${randomUUID().slice(0, 8)}`,
      kind: "entry",
      symbol: params.symbol,
      name: null,
      changePercent: 0,
      price: params.price,
      reason: `${label} setup fired${params.tierName ? ` · ${params.tierName} tier` : ""} — entered at $${params.price.toFixed(2)}.`,
    });
    log.info({ symbol: params.symbol, price: params.price }, "Recorded entry alert");
  } catch (err) {
    log.warn({ err, symbol: params.symbol }, "Failed to record entry alert (non-fatal)");
  }
}

/**
 * Records a real take-profit hit (trade win) to the persisted alerts feed — the durable
 * version of the ephemeral "✅ hit target" toast. Losses are intentionally NOT recorded
 * here (entries + wins only). Best-effort: never throws.
 */
export async function recordWinAlert(
  log: Logger,
  params: { symbol: string; price: number; pnlPercent: number; tierName: string | null }
): Promise<void> {
  try {
    await db.insert(alertsTable).values({
      id: `${params.symbol}_win_${Date.now()}_${randomUUID().slice(0, 8)}`,
      kind: "win",
      symbol: params.symbol,
      name: null,
      changePercent: params.pnlPercent,
      price: params.price,
      reason: `Hit target — closed ${params.pnlPercent >= 0 ? "+" : ""}${params.pnlPercent.toFixed(1)}%. Nice one.`,
    });
    log.info({ symbol: params.symbol, pnlPercent: params.pnlPercent }, "Recorded win alert");
  } catch (err) {
    log.warn({ err, symbol: params.symbol }, "Failed to record win alert (non-fatal)");
  }
}
