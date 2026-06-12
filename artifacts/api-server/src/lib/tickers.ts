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
  stopLossPct: 10.0,
};

// All configs below are optimizer-tuned on 24 months of 30m bars (June 2024–June 2026).
// Scoring: WR² × log(trades) × PF; quadratic boost for WR ≥ 80%.
export const TICKER_CONFIGS: Record<string, TickerConfig> = {

  // ── Broad Market ETFs ────────────────────────────────────────────────────────
  SPY:  { rsiPeriod: 36, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 2,   stopLossPct: 12, name: "SPDR S&P 500 ETF" },
  IWM:  { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2,   stopLossPct: 12, name: "iShares Russell 2000 ETF" },

  // ── Precious Metals ETFs ──────────────────────────────────────────────────────
  GLD:  { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 1.5, stopLossPct: 15, name: "SPDR Gold Shares" },
  SLV:  { rsiPeriod: 14, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 1.5, stopLossPct: 18, name: "iShares Silver Trust" },
  GDX:  { rsiPeriod: 28, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 1.5, stopLossPct: 15, name: "VanEck Gold Miners ETF" },

  // ── Sector ETFs ──────────────────────────────────────────────────────────────
  XLF:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 1.5, stopLossPct: 15, name: "Financials Select Sector SPDR" },
  XLE:  { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 8,  name: "Energy Select Sector SPDR" },
  XLB:  { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 8,  name: "Materials Select Sector SPDR" },
  XLY:  { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 1.5, stopLossPct: 18, name: "Consumer Discret. Select Sector SPDR" },
  XLC:  { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 18, name: "Comm. Services Select Sector SPDR" },
  XLU:  { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 1.5, stopLossPct: 10, name: "Utilities Select Sector SPDR" },
  XLI:  { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 1.5, stopLossPct: 12, name: "Industrials Select Sector SPDR" },
  XLK:  { rsiPeriod: 36, oversoldLevel: 46, bigDipperLevel: 42, takeProfitPct: 1.5, stopLossPct: 15, name: "Technology Select Sector SPDR" },

  // ── Mega-Cap ─────────────────────────────────────────────────────────────────
  AAPL: { rsiPeriod: 14, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 2,   stopLossPct: 18, name: "Apple Inc." },
  META: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 15, name: "Meta Platforms Inc." },
  NVDA: { rsiPeriod: 28, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 1.5, stopLossPct: 18, name: "NVIDIA Corp." },
  TSLA: { rsiPeriod: 28, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 2.5, stopLossPct: 18, name: "Tesla Inc." },
  AVGO: { rsiPeriod: 28, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 2,   stopLossPct: 15, name: "Broadcom Inc." },

  // ── Large-Cap Blue Chip ──────────────────────────────────────────────────────
  V:    { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 7,  name: "Visa Inc." },
  JPM:  { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 2,   stopLossPct: 15, name: "JPMorgan Chase & Co." },
  ORCL: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 1.5, stopLossPct: 15, name: "Oracle Corp." },
  PGR:  { rsiPeriod: 28, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 1.5, stopLossPct: 15, name: "Progressive Corp." },
  COST: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.5, stopLossPct: 10, name: "Costco Wholesale Corp." },
  WMT:  { rsiPeriod: 14, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 1.5, stopLossPct: 15, name: "Walmart Inc." },

  // ── Cybersecurity / Cloud ─────────────────────────────────────────────────────
  PANW: { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 2,   stopLossPct: 18, name: "Palo Alto Networks" },
  DDOG: { rsiPeriod: 28, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 2,   stopLossPct: 18, name: "Datadog Inc." },
  CRM:  { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 1.5, stopLossPct: 12, name: "Salesforce Inc." },
  ZM:   { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 1.5, stopLossPct: 18, name: "Zoom Video Comm." },

  // ── High-Beta Tech / Growth ──────────────────────────────────────────────────
  PLTR: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 5,   stopLossPct: 15, name: "Palantir Technologies" },
  ARM:  { rsiPeriod: 36, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 1.5, stopLossPct: 18, name: "Arm Holdings" },
  SHOP: { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 2,   stopLossPct: 12, name: "Shopify Inc." },
  UBER: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2,   stopLossPct: 12, name: "Uber Technologies" },
  RBLX: { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 4,   stopLossPct: 18, name: "Roblox Corp." },
  BABA: { rsiPeriod: 28, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 2.5, stopLossPct: 18, name: "Alibaba Group" },

  // ── Mega-Cap Tech ────────────────────────────────────────────────────────────
  MSFT: { rsiPeriod: 36, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 1.5, stopLossPct: 12, name: "Microsoft Corp." },
  GOOGL:{ rsiPeriod: 28, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 2,   stopLossPct: 12, name: "Alphabet Inc." },
  AMZN: { rsiPeriod: 28, oversoldLevel: 46, bigDipperLevel: 42, takeProfitPct: 2,   stopLossPct: 18, name: "Amazon.com Inc." },
  AMD:  { rsiPeriod: 36, oversoldLevel: 46, bigDipperLevel: 42, takeProfitPct: 2,   stopLossPct: 15, name: "Advanced Micro Devices" },
  NFLX: { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 2.5, stopLossPct: 18, name: "Netflix Inc." },

  // ── Aerospace / Defense ──────────────────────────────────────────────────────
  BA:   { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 2.5, stopLossPct: 15, name: "Boeing Co." },
  RTX:  { rsiPeriod: 14, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 1.5, stopLossPct: 18, name: "RTX Corp. (Raytheon)" },
  KTOS: { rsiPeriod: 14, oversoldLevel: 52, bigDipperLevel: 48, takeProfitPct: 2.5, stopLossPct: 18, name: "Kratos Defense & Security" },

  // ── Fintech ──────────────────────────────────────────────────────────────────
  HOOD: { rsiPeriod: 28, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 1.5, stopLossPct: 15, name: "Robinhood Markets" },

  // ── High-Volatility / Speculative ────────────────────────────────────────────
  MSTR: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 8,  name: "MicroStrategy Inc." },

  // ── Space & Quantum ──────────────────────────────────────────────────────────
  SPCX: { rsiPeriod: 14, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 3.0, stopLossPct: 18, name: "SpaceX (Space Exploration Technologies)" },
  ASTS: { rsiPeriod: 36, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 1.5, stopLossPct: 18, name: "AST SpaceMobile" },
  RKLB: { rsiPeriod: 14, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 18, name: "Rocket Lab USA" },
  LUNR: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 1.5, stopLossPct: 12, name: "Intuitive Machines" },
  RDW:  { rsiPeriod: 14, oversoldLevel: 48, bigDipperLevel: 44, takeProfitPct: 4,   stopLossPct: 18, name: "Redwire Corp." },
  IONQ: { rsiPeriod: 36, oversoldLevel: 50, bigDipperLevel: 46, takeProfitPct: 2,   stopLossPct: 18, name: "IonQ Inc. (Quantum)" },

  // ── Space ETFs ───────────────────────────────────────────────────────────────
  // NASA: only ~3 months of history (launched March 2026); tuned on available data
  NASA: { rsiPeriod: 28, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 7,  name: "Tema Space Innovators ETF" },
  UFO:  { rsiPeriod: 14, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 1.5, stopLossPct: 18, name: "Procure Space ETF" },

  // ── 2x Leveraged ETFs ────────────────────────────────────────────────────────
  // Leverage amplifies moves ~2x so TP/SL targets are scaled accordingly.
  TSLL: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 5,   stopLossPct: 10, name: "Direxion Daily TSLA Bull 2X" },
  AMZU: { rsiPeriod: 28, oversoldLevel: 42, bigDipperLevel: 38, takeProfitPct: 3,   stopLossPct: 15, name: "Direxion Daily AMZN Bull 2X" },
  MSFU: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 3,   stopLossPct: 18, name: "Direxion Daily MSFT Bull 2X" },
  NVDL: { rsiPeriod: 36, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 4,   stopLossPct: 20, name: "GraniteShares 2x Long NVDA" },

  // ── 3x Leveraged ETFs ────────────────────────────────────────────────────────
  // Leverage amplifies moves ~3x so TP/SL targets are scaled wide.
  TQQQ: { rsiPeriod: 14, oversoldLevel: 40, bigDipperLevel: 36, takeProfitPct: 5,   stopLossPct: 25, name: "ProShares UltraPro QQQ 3X" },
  // SPXL: optimizer found tp=15/11 trades (overfit); using conservative 3x-scaled config
  SPXL: { rsiPeriod: 28, oversoldLevel: 44, bigDipperLevel: 40, takeProfitPct: 6,   stopLossPct: 18, name: "Direxion Daily S&P500 Bull 3X" },
  SOXL: { rsiPeriod: 36, oversoldLevel: 38, bigDipperLevel: 34, takeProfitPct: 5,   stopLossPct: 20, name: "Direxion Daily Semiconductor Bull 3X" },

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
