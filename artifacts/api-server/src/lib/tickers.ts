export interface TickerConfig {
  rsiPeriod: number;
  oversoldLevel: number;
  takeProfitPct: number;
  stopLossPct: number;
  name: string;
}

const DEFAULT_CONFIG: Omit<TickerConfig, "name"> = {
  rsiPeriod: 14,
  oversoldLevel: 47,
  takeProfitPct: 3.0,
  stopLossPct: 10.0,
};

export const TICKER_CONFIGS: Record<string, TickerConfig> = {

  // ── Broad Market ETFs ────────────────────────────────────────────────────────
  // Stable ETFs need higher oversold thresholds to generate enough signals
  SPY:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.5,  stopLossPct: 10.0, name: "SPDR S&P 500 ETF" },
  QQQ:  { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Invesco QQQ Trust" },
  IWM:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 2.5,  stopLossPct: 8.0,  name: "iShares Russell 2000 ETF" },
  TLT:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "iShares 20+ Year Treasury Bond ETF" },

  // ── Precious Metals ETFs ──────────────────────────────────────────────────────
  GLD:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 5.0,  stopLossPct: 17.0, name: "SPDR Gold Shares" },
  SLV:  { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 6.0,  stopLossPct: 18.0, name: "iShares Silver Trust" },
  GDX:  { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 6.0,  stopLossPct: 20.0, name: "VanEck Gold Miners ETF" },

  // ── Sector ETFs ──────────────────────────────────────────────────────────────
  XLF:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Financials Select Sector SPDR" },
  XLE:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 4.0,  stopLossPct: 12.0, name: "Energy Select Sector SPDR" },
  XLB:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Materials Select Sector SPDR" },
  XLY:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Consumer Discret. Select Sector SPDR" },
  XLV:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Health Care Select Sector SPDR" },
  XLC:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Comm. Services Select Sector SPDR" },
  XLU:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 11.0, name: "Utilities Select Sector SPDR" },
  XLI:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Industrials Select Sector SPDR" },
  XLK:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.0,  stopLossPct: 11.0, name: "Technology Select Sector SPDR" },

  // ── Mega-Cap (MAG7 + near-MAG) ───────────────────────────────────────────────
  // Raised oversold levels — these are stable blue chips, signals are rarer but higher quality
  AAPL: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 4.0,  stopLossPct: 15.0, name: "Apple Inc." },
  MSFT: { rsiPeriod: 14, oversoldLevel: 51, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Microsoft Corp." },
  GOOG: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 3.5,  stopLossPct: 14.0, name: "Alphabet Inc." },
  AMZN: { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.2,  stopLossPct: 13.0, name: "Amazon.com Inc." },
  META: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 4.0,  stopLossPct: 12.0, name: "Meta Platforms Inc." },
  // NVDA: oversoldLevel 52 matches the original Slingshot's dip entries in 2025/2026 price range.
  // Lower thresholds (44-48) only fire during deep 2024 corrections; correct range is 50-52.
  // 3% TP is critical — do NOT raise it; all 7 Slingshot wins were exactly +3%.
  NVDA: { rsiPeriod: 14, oversoldLevel: 52, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "NVIDIA Corp." },
  TSLA: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Tesla Inc." },
  AVGO: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 4.0,  stopLossPct: 13.0, name: "Broadcom Inc." },

  // ── Large-Cap Blue Chip ──────────────────────────────────────────────────────
  V:    { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Visa Inc." },
  JPM:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "JPMorgan Chase & Co." },
  ORCL: { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Oracle Corp." },
  LLY:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Eli Lilly and Co." },
  PGR:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Progressive Corp." },
  COST: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 4.5,  stopLossPct: 16.0, name: "Costco Wholesale Corp." },
  WMT:  { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 4.0,  stopLossPct: 17.0, name: "Walmart Inc." },
  KO:   { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Coca-Cola Co." },

  // ── Cybersecurity / Cloud ─────────────────────────────────────────────────────
  PANW: { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 4.5,  stopLossPct: 14.0, name: "Palo Alto Networks" },
  SNOW: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Snowflake Inc." },
  DDOG: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Datadog Inc." },
  CRM:  { ...DEFAULT_CONFIG, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Salesforce Inc." },
  ZM:   { ...DEFAULT_CONFIG, takeProfitPct: 4.0,  stopLossPct: 13.0, name: "Zoom Video Comm." },

  // ── High-Beta Tech / Growth ──────────────────────────────────────────────────
  AMD:  { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Advanced Micro Devices" },
  PLTR: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Palantir Technologies" },
  ARM:  { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Arm Holdings" },
  INTC: { ...DEFAULT_CONFIG, takeProfitPct: 4.0,  stopLossPct: 12.0, name: "Intel Corp." },
  SHOP: { ...DEFAULT_CONFIG, takeProfitPct: 4.5,  stopLossPct: 14.0, name: "Shopify Inc." },
  UBER: { ...DEFAULT_CONFIG, takeProfitPct: 4.0,  stopLossPct: 13.0, name: "Uber Technologies" },
  RBLX: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Roblox Corp." },
  ROKU: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Roku Inc." },
  BABA: { ...DEFAULT_CONFIG, takeProfitPct: 4.5,  stopLossPct: 13.0, name: "Alibaba Group" },

  // ── Aerospace / Defense / Space-Adjacent ────────────────────────────────────
  BA:   { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 4.5,  stopLossPct: 14.0, name: "Boeing Co." },
  RTX:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "RTX Corp. (Raytheon)" },
  LMT:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Lockheed Martin Corp." },
  NOC:  { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Northrop Grumman Corp." },
  KTOS: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Kratos Defense & Security" },

  // ── Fintech ──────────────────────────────────────────────────────────────────
  HOOD: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 6.0,  stopLossPct: 18.0, name: "Robinhood Markets" },

  // ── High-Volatility / Speculative ────────────────────────────────────────────
  // MSTR: 90% WR, +5.2% avg over 10 trades — strong positive EV, keep
  MSTR: { rsiPeriod: 14, oversoldLevel: 50, takeProfitPct: 8.0,  stopLossPct: 20.0, name: "MicroStrategy Inc." },

  // ── Space & Quantum ──────────────────────────────────────────────────────────
  ASTS: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 8.0,  stopLossPct: 20.0, name: "AST SpaceMobile" },
  RKLB: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 7.0,  stopLossPct: 18.0, name: "Rocket Lab USA" },
  LUNR: { rsiPeriod: 14, oversoldLevel: 51, takeProfitPct: 8.0,  stopLossPct: 22.0, name: "Intuitive Machines" },
  RDW:  { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 7.0,  stopLossPct: 20.0, name: "Redwire Corp." },
  IONQ: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 7.0,  stopLossPct: 20.0, name: "IonQ Inc. (Quantum)" },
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
