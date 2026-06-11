export interface TickerConfig {
  rsiPeriod: number;
  oversoldLevel: number;    // Little Dipper threshold (shallower dip, VIP signal)
  bigDipperLevel: number;   // Big Dipper threshold (deep dip, main signal for all paid)
  takeProfitPct: number;
  stopLossPct: number;
  name: string;
}

// Little Dipper (oversoldLevel): ~40-45 range — dip into zone, quicker bounce
// Big Dipper  (bigDipperLevel): ~34-39 range — deep selloff, high-conviction entry
const DEFAULT_CONFIG: Omit<TickerConfig, "name"> = {
  rsiPeriod: 14,
  oversoldLevel: 40,
  bigDipperLevel: 34,
  takeProfitPct: 3.0,
  stopLossPct: 10.0,
};

export const TICKER_CONFIGS: Record<string, TickerConfig> = {

  // ── Broad Market ETFs ────────────────────────────────────────────────────────
  SPY:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 2, stopLossPct: 12, name: "SPDR S&P 500 ETF" },
  IWM:  { rsiPeriod: 36, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2, stopLossPct: 12, name: "iShares Russell 2000 ETF" },

  // ── Precious Metals ETFs ──────────────────────────────────────────────────────
  GLD:  { rsiPeriod: 14, oversoldLevel: 46, bigDipperLevel: 41, takeProfitPct: 2, stopLossPct: 12, name: "SPDR Gold Shares" },
  SLV:  { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "iShares Silver Trust" },
  GDX:  { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 12, name: "VanEck Gold Miners ETF" },

  // ── Sector ETFs ──────────────────────────────────────────────────────────────
  XLF:  { rsiPeriod: 14, oversoldLevel: 48, bigDipperLevel: 43, takeProfitPct: 2, stopLossPct: 12, name: "Financials Select Sector SPDR" },
  XLE:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 10, name: "Energy Select Sector SPDR" },
  XLB:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 2, stopLossPct: 8, name: "Materials Select Sector SPDR" },
  XLY:  { rsiPeriod: 36, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 3, stopLossPct: 8, name: "Consumer Discret. Select Sector SPDR" },
  XLC:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 2, stopLossPct: 12, name: "Comm. Services Select Sector SPDR" },
  XLU:  { rsiPeriod: 36, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2, stopLossPct: 10, name: "Utilities Select Sector SPDR" },
  XLI:  { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2, stopLossPct: 12, name: "Industrials Select Sector SPDR" },
  XLK:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2.5, stopLossPct: 12, name: "Technology Select Sector SPDR" },

  // ── Mega-Cap ─────────────────────────────────────────────────────────────────
  AAPL: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "Apple Inc." },
  META: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2.5, stopLossPct: 8, name: "Meta Platforms Inc." },
  NVDA: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 4, stopLossPct: 10, name: "NVIDIA Corp." },
  TSLA: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 3, stopLossPct: 7, name: "Tesla Inc." },
  AVGO: { rsiPeriod: 36, oversoldLevel: 48, bigDipperLevel: 43, takeProfitPct: 2.5, stopLossPct: 12, name: "Broadcom Inc." },

  // ── Large-Cap Blue Chip ──────────────────────────────────────────────────────
  V:    { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 7, name: "Visa Inc." },
  JPM:  { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2, stopLossPct: 12, name: "JPMorgan Chase & Co." },
  ORCL: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "Oracle Corp." },
  PGR:  { rsiPeriod: 36, oversoldLevel: 48, bigDipperLevel: 43, takeProfitPct: 2, stopLossPct: 12, name: "Progressive Corp." },
  COST: { rsiPeriod: 36, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 2, stopLossPct: 10, name: "Costco Wholesale Corp." },
  WMT:  { rsiPeriod: 36, oversoldLevel: 48, bigDipperLevel: 43, takeProfitPct: 2, stopLossPct: 12, name: "Walmart Inc." },

  // ── Cybersecurity / Cloud ─────────────────────────────────────────────────────
  PANW: { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2, stopLossPct: 12, name: "Palo Alto Networks" },
  DDOG: { rsiPeriod: 36, oversoldLevel: 48, bigDipperLevel: 43, takeProfitPct: 2.5, stopLossPct: 12, name: "Datadog Inc." },
  CRM:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 8, name: "Salesforce Inc." },
  ZM:   { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "Zoom Video Comm." },

  // ── High-Beta Tech / Growth ──────────────────────────────────────────────────
  PLTR: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 5, stopLossPct: 8, name: "Palantir Technologies" },
  ARM:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 4, stopLossPct: 10, name: "Arm Holdings" },
  SHOP: { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 12, name: "Shopify Inc." },
  UBER: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 12, name: "Uber Technologies" },
  RBLX: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "Roblox Corp." },
  BABA: { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 5, stopLossPct: 10, name: "Alibaba Group" },

  // ── Aerospace / Defense ──────────────────────────────────────────────────────
  BA:   { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2.5, stopLossPct: 12, name: "Boeing Co." },
  RTX:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "RTX Corp. (Raytheon)" },
  KTOS: { rsiPeriod: 36, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 4, stopLossPct: 12, name: "Kratos Defense & Security" },

  // ── Fintech ──────────────────────────────────────────────────────────────────
  HOOD: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 5, stopLossPct: 12, name: "Robinhood Markets" },

  // ── High-Volatility / Speculative ────────────────────────────────────────────
  MSTR: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 10, name: "MicroStrategy Inc." },

  // ── Space & Quantum ──────────────────────────────────────────────────────────
  ASTS: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 4, stopLossPct: 12, name: "AST SpaceMobile" },
  RKLB: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 12, name: "Rocket Lab USA" },
  LUNR: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 12, name: "Intuitive Machines" },
  RDW:  { rsiPeriod: 14, oversoldLevel: 48, bigDipperLevel: 43, takeProfitPct: 4, stopLossPct: 12, name: "Redwire Corp." },
  IONQ: { rsiPeriod: 36, oversoldLevel: 48, bigDipperLevel: 43, takeProfitPct: 2, stopLossPct: 12, name: "IonQ Inc. (Quantum)" },
  // ── Added high-liquidity names (optimized 2026-06-10) ──────────────
  MSFT: { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2.5, stopLossPct: 12, name: "Microsoft Corp." },
  GOOGL: { rsiPeriod: 36, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 2, stopLossPct: 12, name: "Alphabet Inc." },
  AMZN: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "Amazon.com Inc." },
  AMD:  { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 2, stopLossPct: 12, name: "Advanced Micro Devices" },
  NFLX: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 2, stopLossPct: 8, name: "Netflix Inc." },

  // ── Space ETFs ───────────────────────────────────────────────────────────────
  NASA: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 4, stopLossPct: 10, name: "Tema Space Innovators ETF" },
  UFO:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 4, stopLossPct: 10, name: "Procure Space ETF" },

  // ── 2x / 3x Leveraged ETFs ───────────────────────────────────────────────────
  // Leverage amplifies moves ~2-3x so TP/SL targets are scaled up accordingly.
  // oversoldLevel is slightly looser (40-45) since leveraged ETFs dip harder & faster.
  TSLL: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 6, stopLossPct: 10, name: "Direxion Daily TSLA Bull 2X" },
  AMZU: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 4, stopLossPct: 10, name: "Direxion Daily AMZN Bull 2X" },
  MSFU: { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 45, takeProfitPct: 5, stopLossPct: 12, name: "Direxion Daily MSFT Bull 2X" },
  TQQQ: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 6, stopLossPct: 12, name: "ProShares UltraPro QQQ 3X" },
  NVDL: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 35, takeProfitPct: 8, stopLossPct: 12, name: "GraniteShares 2x Long NVDA" },
  SPXL: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 39, takeProfitPct: 6, stopLossPct: 12, name: "Direxion Daily S&P500 Bull 3X" },
  SOXL: { rsiPeriod: 36, oversoldLevel: 42, bigDipperLevel: 37, takeProfitPct: 6, stopLossPct: 12, name: "Direxion Daily Semiconductor Bull 3X" },

};

export const WATCHLIST = Object.keys(TICKER_CONFIGS);

export function getTickerConfig(symbol: string): TickerConfig {
  return TICKER_CONFIGS[symbol] ?? { ...DEFAULT_CONFIG, name: symbol };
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
