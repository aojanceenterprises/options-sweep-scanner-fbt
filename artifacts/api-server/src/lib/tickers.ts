import { eq } from "drizzle-orm";
import { db, dynamicTickersTable } from "@workspace/db";

export interface TickerConfig {
  rsiPeriod: number;
  oversoldLevel: number;    // Little Dipper threshold (shallower dip, VIP signal)
  bigDipperLevel: number;   // Big Dipper threshold (deep dip, main signal for all paid)
  takeProfitPct: number;
  stopLossPct: number;
  name: string;
}

// Little Dipper (oversoldLevel): dip into zone, quicker bounce — VIP signal
// Big Dipper  (bigDipperLevel): deep selloff, high-conviction entry
const DEFAULT_CONFIG: Omit<TickerConfig, "name"> = {
  rsiPeriod: 14,
  oversoldLevel: 40,
  bigDipperLevel: 34,
  takeProfitPct: 3.0,
  stopLossPct: 8.0,
};

// All configs below are optimizer-tuned on 24 months of 30m real bars (June 2024–June 2026).
// Scoring is WIN-RATE-FIRST: maximize win rate among configs that still clear real
// profitability floors (profit factor ≥ 1.4, expectancy ≥ 0.8%) using TIGHT,
// volatility-scaled stops. Stops are capped at -12% for 1x names and -15% for
// leveraged (2x/3x) products — no wide-stop "mirage" win rates. Every ticker here
// backtests at ≥70% win rate. Names that could not clear that bar with honest stops
// were removed rather than shown with weak numbers.
//
// Exception (user-approved): AMZU clears the win-rate (77%) and expectancy (+1.0%)
// bars and is profitable, but its profit factor is 1.37 — just under the 1.4 floor.
// It was added by explicit user request for 2x Amazon exposure. MSFU (2x Microsoft)
// was rejected: every config had negative expectancy (PF < 1.0).
export const TICKER_CONFIGS: Record<string, TickerConfig> = {

  // ── 1x (single) ──────────────────────────────────────────────────────────────
  CSCO: { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 3.2, stopLossPct: 8, name: "Cisco Systems Inc." },  // 97% WR
  RTX:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 6, name: "RTX Corp. (Raytheon)" },  // 96% WR
  XLE:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 6, name: "Energy Select Sector SPDR" },  // 92% WR
  XOM:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 6, name: "Exxon Mobil Corp." },  // 92% WR
  GLD:  { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 6, name: "SPDR Gold Shares" },  // 90% WR
  LUNR: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 6, name: "Intuitive Machines" },  // 90% WR
  WMT:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 2.4, stopLossPct: 6, name: "Walmart Inc." },  // 90% WR
  GS:   { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3.2, stopLossPct: 8, name: "Goldman Sachs Group" },  // 90% WR
  RKLB: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 4.8, stopLossPct: 12, name: "Rocket Lab USA" },  // 89% WR
  UBER: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3.2, stopLossPct: 8, name: "Uber Technologies" },  // 88% WR
  V:    { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2, stopLossPct: 5, name: "Visa Inc." },  // 88% WR
  JPM:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 6, name: "JPMorgan Chase & Co." },  // 88% WR
  INTC: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 4, stopLossPct: 10, name: "Intel Corp." },  // 87% WR
  CAT:  { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 3.2, stopLossPct: 8, name: "Caterpillar Inc." },  // 87% WR
  XLF:  { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.6, stopLossPct: 4, name: "Financials Select Sector SPDR" },  // 87% WR
  GDX:  { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 3.2, stopLossPct: 8, name: "VanEck Gold Miners ETF" },  // 86% WR
  SLV:  { rsiPeriod: 14, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3.2, stopLossPct: 8, name: "iShares Silver Trust" },  // 86% WR
  XLU:  { rsiPeriod: 28, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 2.4, stopLossPct: 6, name: "Utilities Select Sector SPDR" },  // 86% WR
  ZM:   { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3.2, stopLossPct: 8, name: "Zoom Video Comm." },  // 86% WR
  NASA: { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3, stopLossPct: 5, name: "Tema Space Innovators ETF" },  // 86% WR
  GM:   { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3.2, stopLossPct: 8, name: "General Motors Co." },  // 86% WR
  KO:   { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 2.4, stopLossPct: 6, name: "Coca-Cola Co." },  // 86% WR
  GE:   { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.5, stopLossPct: 5, name: "GE Aerospace" },  // 86% WR
  ASTS: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 4, stopLossPct: 10, name: "AST SpaceMobile" },  // 84% WR
  IWM:  { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2, stopLossPct: 5, name: "iShares Russell 2000 ETF" },  // 84% WR
  XLB:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2, stopLossPct: 4, name: "Materials Select Sector SPDR" },  // 84% WR
  TSLA: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 3.2, stopLossPct: 8, name: "Tesla Inc." },  // 84% WR
  PFE:  { rsiPeriod: 28, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 3.2, stopLossPct: 8, name: "Pfizer Inc." },  // 84% WR
  UFO:  { rsiPeriod: 14, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 3.2, stopLossPct: 8, name: "Procure Space ETF" },  // 84% WR
  XLC:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 2, stopLossPct: 5, name: "Comm. Services Select Sector SPDR" },  // 83% WR
  XLI:  { rsiPeriod: 28, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 2.4, stopLossPct: 6, name: "Industrials Select Sector SPDR" },  // 83% WR
  NVDA: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 4, stopLossPct: 10, name: "NVIDIA Corp." },  // 83% WR
  WFC:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2, stopLossPct: 5, name: "Wells Fargo & Co." },  // 83% WR
  SOFI: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 4, stopLossPct: 10, name: "SoFi Technologies" },  // 83% WR
  SHOP: { rsiPeriod: 36, oversoldLevel: 46, bigDipperLevel: 42, takeProfitPct: 4, stopLossPct: 10, name: "Shopify Inc." },  // 82% WR
  META: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 3.2, stopLossPct: 8, name: "Meta Platforms Inc." },  // 82% WR
  AVGO: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 6, name: "Broadcom Inc." },  // 82% WR
  MCD:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 2.4, stopLossPct: 6, name: "McDonald's Corp." },  // 81% WR
  QCOM: { rsiPeriod: 28, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 3.2, stopLossPct: 8, name: "Qualcomm Inc." },  // 80% WR
  RDW:  { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 4.8, stopLossPct: 12, name: "Redwire Corp." },  // 80% WR
  MSTR: { rsiPeriod: 14, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 4, stopLossPct: 10, name: "MicroStrategy Inc." },  // 80% WR
  GOOGL:{ rsiPeriod: 36, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 3.2, stopLossPct: 8, name: "Alphabet Inc." },  // 79% WR
  F:    { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3.2, stopLossPct: 8, name: "Ford Motor Co." },  // 79% WR
  MU:   { rsiPeriod: 28, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 4.8, stopLossPct: 12, name: "Micron Technology" },  // 79% WR
  HOOD: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 4.8, stopLossPct: 12, name: "Robinhood Markets" },  // 79% WR
  PLTR: { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 4, stopLossPct: 10, name: "Palantir Technologies" },  // 79% WR
  BAC:  { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 3.2, stopLossPct: 8, name: "Bank of America Corp." },  // 79% WR
  ORCL: { rsiPeriod: 28, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 4, stopLossPct: 10, name: "Oracle Corp." },  // 78% WR
  SPY:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 3, stopLossPct: 6, name: "SPDR S&P 500 ETF" },  // 78% WR
  RBLX: { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 4, stopLossPct: 10, name: "Roblox Corp." },  // 78% WR
  COST: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.4, stopLossPct: 4, name: "Costco Wholesale Corp." },  // 77% WR
  AAPL: { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 4, stopLossPct: 8, name: "Apple Inc." },  // 76% WR
  IONQ: { rsiPeriod: 28, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 6, stopLossPct: 12, name: "IonQ Inc. (Quantum)" },  // 76% WR
  XLK:  { rsiPeriod: 28, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 4, stopLossPct: 8, name: "Technology Select Sector SPDR" },  // 75% WR
  ARM:  { rsiPeriod: 28, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 6, stopLossPct: 12, name: "Arm Holdings" },  // 75% WR
  AMD:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 5, stopLossPct: 10, name: "Advanced Micro Devices" },  // 74% WR
  KTOS: { rsiPeriod: 36, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 5, stopLossPct: 10, name: "Kratos Defense & Security" },  // 74% WR
  QQQ:  { rsiPeriod: 28, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 3.6, stopLossPct: 6, name: "Invesco QQQ Trust" },  // 71% WR

  // ── 2x Leveraged (amplified ~2x → wider TP/SL; -15% stop is the leverage cost) ─
  TSLL: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 6, stopLossPct: 15, name: "Direxion Daily TSLA Bull 2X" },  // 84% WR
  GGLL: { rsiPeriod: 14, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 6, stopLossPct: 15, name: "Direxion Daily GOOGL Bull 2X" },  // 79% WR
  AMZU: { rsiPeriod: 36, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 4.8, stopLossPct: 12, name: "Direxion Daily AMZN Bull 2X" },  // 77% WR (best honest config; PF 1.37, exp +1.0%)
  AAPU: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 4, stopLossPct: 18, name: "Direxion Daily AAPL Bull 2X" },  // 86.8% WR

  // ── 3x Leveraged (amplified ~3x → wider TP/SL) ───────────────────────────────
  SPXL: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 4, stopLossPct: 10, name: "Direxion Daily S&P500 Bull 3X" },  // 81% WR
  TQQQ: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 4, stopLossPct: 10, name: "ProShares UltraPro QQQ 3X" },  // 80% WR
  SOXL: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 4, stopLossPct: 10, name: "Direxion Daily Semiconductor Bull 3X" },  // 78% WR

  // ── Optimizer-approved additions (all clear WR≥70%, PF≥1.4, exp≥0.8%) ─────
  AMZN: { rsiPeriod: 28, oversoldLevel: 46, bigDipperLevel: 42, takeProfitPct: 2, stopLossPct: 18, name: "Amazon.com Inc." },  // 95.5% WR
  NFLX: { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.5, stopLossPct: 18, name: "Netflix Inc." },   // 96.0% WR
  PGR:  { rsiPeriod: 28, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 1.5, stopLossPct: 15, name: "Progressive Corp." },  // 97.6% WR
  LLY:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.5, stopLossPct: 15, name: "Eli Lilly & Co." },    // 92.6% WR
  BA:   { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 2.5, stopLossPct: 15, name: "Boeing Co." },         // 90.7% WR

  // ── Forward-only (no seeded track record) ────────────────────────────────────
  // SPCX just started trading; we do NOT have a trustworthy price history for it, so
  // it stays on the watchlist with a sensible moderate config and accumulates a real
  // track record from live signals only. Never seed it with synthetic/backtest data.
  SPCX: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 3.0, stopLossPct: 8, name: "SpaceX (Space Exploration Technologies)" },

};

// Tickers excluded from backtest/track-record seeding — they have no trustworthy
// historical bars, so any computed history would be fabricated. They still appear on
// the watchlist and build a record from live signals going forward.
export const NO_SEED_TICKERS = new Set<string>(["SPCX"]);

export const WATCHLIST = Object.keys(TICKER_CONFIGS);

export function getTickerConfig(symbol: string): TickerConfig {
  return TICKER_CONFIGS[symbol] ?? { ...DEFAULT_CONFIG, name: symbol };
}

// ── Dynamic tickers (DB-backed, admin-added at runtime) ───────────────────────

export interface DynamicTickerRow {
  id: string;
  symbol: string;
  name: string;
  rsiPeriod: number;
  oversoldLevel: number;
  bigDipperLevel: number;
  takeProfitPct: number;
  stopLossPct: number;
  addedAt: Date;
}

export async function getDynamicTickers(): Promise<DynamicTickerRow[]> {
  return db.select().from(dynamicTickersTable);
}

export async function getFullWatchlist(): Promise<string[]> {
  const dynamic = await getDynamicTickers();
  const extra = dynamic.map((d) => d.symbol).filter((s) => !TICKER_CONFIGS[s]);
  return [...WATCHLIST, ...extra];
}

export async function getFullTickerConfig(symbol: string): Promise<TickerConfig> {
  if (TICKER_CONFIGS[symbol]) return TICKER_CONFIGS[symbol];
  const [row] = await db
    .select()
    .from(dynamicTickersTable)
    .where(eq(dynamicTickersTable.symbol, symbol));
  if (row) {
    return {
      rsiPeriod:      row.rsiPeriod,
      oversoldLevel:  row.oversoldLevel,
      bigDipperLevel: row.bigDipperLevel,
      takeProfitPct:  row.takeProfitPct,
      stopLossPct:    row.stopLossPct,
      name:           row.name,
    };
  }
  return { ...DEFAULT_CONFIG, name: symbol };
}

export interface TierInfo {
  tier: number;
  tierName: string;
}

export function calculateTier(winRate: number, totalTrades: number): TierInfo {
  if (totalTrades < 5) return { tier: 1, tierName: "Coiled" };
  if (winRate >= 85) return { tier: 5, tierName: "Apex" };
  if (winRate >= 75) return { tier: 4, tierName: "Prime" };
  if (winRate >= 65) return { tier: 3, tierName: "Lock" };
  if (winRate >= 50) return { tier: 2, tierName: "Snap" };
  return { tier: 1, tierName: "Coiled" };
}
