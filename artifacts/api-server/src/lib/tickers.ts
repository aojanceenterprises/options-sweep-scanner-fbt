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
  SPY:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3.5,  stopLossPct: 5.0,  name: "SPDR S&P 500 ETF" },
  IWM:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3.5,  stopLossPct: 5.0,  name: "iShares Russell 2000 ETF" },

  // ── Precious Metals ETFs ──────────────────────────────────────────────────────
  GLD:  { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 5.0,  stopLossPct: 8.0,  name: "SPDR Gold Shares" },
  SLV:  { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 6.0,  stopLossPct: 10.0, name: "iShares Silver Trust" },
  GDX:  { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 6.0,  stopLossPct: 10.0, name: "VanEck Gold Miners ETF" },

  // ── Sector ETFs ──────────────────────────────────────────────────────────────
  XLF:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3.5,  stopLossPct: 5.0,  name: "Financials Select Sector SPDR" },
  XLE:  { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 4.5,  stopLossPct: 7.0,  name: "Energy Select Sector SPDR" },
  XLB:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 4.0,  stopLossPct: 6.0,  name: "Materials Select Sector SPDR" },
  XLY:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 4.0,  stopLossPct: 6.0,  name: "Consumer Discret. Select Sector SPDR" },
  XLC:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3.5,  stopLossPct: 5.0,  name: "Comm. Services Select Sector SPDR" },
  XLU:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3.5,  stopLossPct: 5.0,  name: "Utilities Select Sector SPDR" },
  XLI:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3.5,  stopLossPct: 5.0,  name: "Industrials Select Sector SPDR" },
  XLK:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 34, takeProfitPct: 3.5,  stopLossPct: 6.0,  name: "Technology Select Sector SPDR" },

  // ── Mega-Cap ─────────────────────────────────────────────────────────────────
  AAPL: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 3.5,  stopLossPct: 8.0,  name: "Apple Inc." },
  META: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 5.0,  stopLossPct: 8.0,  name: "Meta Platforms Inc." },
  // NVDA: moves fast, wider zone. TP=3% critical — do NOT raise.
  NVDA: { rsiPeriod: 14, oversoldLevel: 45, bigDipperLevel: 39, takeProfitPct: 3.0,  stopLossPct: 8.0,  name: "NVIDIA Corp." },
  TSLA: { rsiPeriod: 14, oversoldLevel: 43, bigDipperLevel: 37, takeProfitPct: 6.0,  stopLossPct: 8.0,  name: "Tesla Inc." },
  AVGO: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 5.0,  stopLossPct: 8.0,  name: "Broadcom Inc." },

  // ── Large-Cap Blue Chip ──────────────────────────────────────────────────────
  V:    { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 3.5,  stopLossPct: 6.0,  name: "Visa Inc." },
  JPM:  { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 3.5,  stopLossPct: 6.0,  name: "JPMorgan Chase & Co." },
  ORCL: { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 4.0,  stopLossPct: 7.0,  name: "Oracle Corp." },
  PGR:  { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 4.0,  stopLossPct: 7.0,  name: "Progressive Corp." },
  COST: { rsiPeriod: 14, oversoldLevel: 43, bigDipperLevel: 37, takeProfitPct: 4.5,  stopLossPct: 8.0,  name: "Costco Wholesale Corp." },
  WMT:  { rsiPeriod: 14, oversoldLevel: 43, bigDipperLevel: 37, takeProfitPct: 4.0,  stopLossPct: 7.0,  name: "Walmart Inc." },

  // ── Cybersecurity / Cloud ─────────────────────────────────────────────────────
  PANW: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 5.0,  stopLossPct: 8.0,  name: "Palo Alto Networks" },
  DDOG: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 7.0,  stopLossPct: 7.0,  name: "Datadog Inc." },
  CRM:  { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 4.0,  stopLossPct: 7.0,  name: "Salesforce Inc." },
  ZM:   { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 4.5,  stopLossPct: 8.0,  name: "Zoom Video Comm." },

  // ── High-Beta Tech / Growth ──────────────────────────────────────────────────
  PLTR: { rsiPeriod: 14, oversoldLevel: 43, bigDipperLevel: 37, takeProfitPct: 5.0,  stopLossPct: 10.0, name: "Palantir Technologies" },
  ARM:  { rsiPeriod: 14, oversoldLevel: 43, bigDipperLevel: 37, takeProfitPct: 6.0,  stopLossPct: 9.0,  name: "Arm Holdings" },
  SHOP: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 5.0,  stopLossPct: 8.0,  name: "Shopify Inc." },
  UBER: { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 4.5,  stopLossPct: 7.0,  name: "Uber Technologies" },
  RBLX: { rsiPeriod: 14, oversoldLevel: 43, bigDipperLevel: 37, takeProfitPct: 6.0,  stopLossPct: 9.0,  name: "Roblox Corp." },
  BABA: { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 5.0,  stopLossPct: 8.0,  name: "Alibaba Group" },

  // ── Aerospace / Defense ──────────────────────────────────────────────────────
  BA:   { rsiPeriod: 14, oversoldLevel: 42, bigDipperLevel: 36, takeProfitPct: 5.0,  stopLossPct: 8.0,  name: "Boeing Co." },
  RTX:  { rsiPeriod: 14, oversoldLevel: 41, bigDipperLevel: 35, takeProfitPct: 4.0,  stopLossPct: 6.0,  name: "RTX Corp. (Raytheon)" },
  KTOS: { rsiPeriod: 14, oversoldLevel: 43, bigDipperLevel: 37, takeProfitPct: 6.0,  stopLossPct: 9.0,  name: "Kratos Defense & Security" },

  // ── Fintech ──────────────────────────────────────────────────────────────────
  HOOD: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 38, takeProfitPct: 7.0,  stopLossPct: 10.0, name: "Robinhood Markets" },

  // ── High-Volatility / Speculative ────────────────────────────────────────────
  MSTR: { rsiPeriod: 14, oversoldLevel: 45, bigDipperLevel: 39, takeProfitPct: 10.0, stopLossPct: 12.0, name: "MicroStrategy Inc." },

  // ── Space & Quantum ──────────────────────────────────────────────────────────
  ASTS: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 38, takeProfitPct: 10.0, stopLossPct: 12.0, name: "AST SpaceMobile" },
  RKLB: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 38, takeProfitPct: 8.0,  stopLossPct: 10.0, name: "Rocket Lab USA" },
  LUNR: { rsiPeriod: 14, oversoldLevel: 46, bigDipperLevel: 40, takeProfitPct: 10.0, stopLossPct: 12.0, name: "Intuitive Machines" },
  RDW:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 38, takeProfitPct: 8.0,  stopLossPct: 10.0, name: "Redwire Corp." },
  IONQ: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 38, takeProfitPct: 8.0,  stopLossPct: 10.0, name: "IonQ Inc. (Quantum)" },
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
