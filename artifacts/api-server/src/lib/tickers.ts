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
  SPY:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.5,  stopLossPct: 10.0, name: "SPDR S&P 500 ETF" },
  QQQ:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Invesco QQQ Trust" },
  IWM:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 2.2,  stopLossPct: 7.5,  name: "iShares Russell 2000 ETF" },
  TLT:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "iShares 20+ Year Treasury Bond ETF" },
  GLD:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 5.0,  stopLossPct: 17.0, name: "SPDR Gold Shares" },

  // ── Sector ETFs ──────────────────────────────────────────────────────────────
  XLF:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Financials Select Sector SPDR" },
  XLE:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 4.0,  stopLossPct: 12.0, name: "Energy Select Sector SPDR" },
  XLB:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Materials Select Sector SPDR" },
  XLY:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Consumer Discret. Select Sector SPDR" },
  XLV:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Health Care Select Sector SPDR" },
  XLC:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Comm. Services Select Sector SPDR" },
  XLU:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.0,  stopLossPct: 11.0, name: "Utilities Select Sector SPDR" },
  XLI:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Industrials Select Sector SPDR" },
  XLK:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.0,  stopLossPct: 11.0, name: "Technology Select Sector SPDR" },

  // ── Mega-Cap / Blue Chip ─────────────────────────────────────────────────────
  AAPL: { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 4.0,  stopLossPct: 15.0, name: "Apple Inc." },
  MSFT: { rsiPeriod: 14, oversoldLevel: 48, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Microsoft Corp." },
  GOOG: { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.5,  stopLossPct: 14.0, name: "Alphabet Inc." },
  AMZN: { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 3.2,  stopLossPct: 13.0, name: "Amazon.com Inc." },
  META: { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 4.0,  stopLossPct: 12.0, name: "Meta Platforms Inc." },
  NVDA: { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "NVIDIA Corp." },
  AVGO: { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 4.0,  stopLossPct: 13.0, name: "Broadcom Inc." },
  V:    { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Visa Inc." },
  JPM:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "JPMorgan Chase & Co." },
  ORCL: { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Oracle Corp." },

  // ── Cybersecurity / Cloud ─────────────────────────────────────────────────────
  PANW: { rsiPeriod: 14, oversoldLevel: 47, takeProfitPct: 4.5,  stopLossPct: 14.0, name: "Palo Alto Networks" },
  CRWD: { ...DEFAULT_CONFIG, takeProfitPct: 4.5,  stopLossPct: 14.0, name: "CrowdStrike Holdings" },
  SNOW: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Snowflake Inc." },
  DDOG: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Datadog Inc." },
  CRM:  { ...DEFAULT_CONFIG, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Salesforce Inc." },
  ZM:   { ...DEFAULT_CONFIG, takeProfitPct: 4.0,  stopLossPct: 13.0, name: "Zoom Video Comm." },

  // ── Defensive / Dividend / Consumer ─────────────────────────────────────────
  PGR:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Progressive Corp." },
  LLY:  { rsiPeriod: 14, oversoldLevel: 44, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Eli Lilly and Co." },
  COST: { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 4.5,  stopLossPct: 16.0, name: "Costco Wholesale Corp." },
  WMT:  { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 4.0,  stopLossPct: 17.0, name: "Walmart Inc." },
  KO:   { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Coca-Cola Co." },

  // ── Aerospace / Defense / Space-Adjacent ────────────────────────────────────
  BA:   { rsiPeriod: 14, oversoldLevel: 46, takeProfitPct: 4.5,  stopLossPct: 14.0, name: "Boeing Co." },
  RTX:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "RTX Corp. (Raytheon)" },
  LMT:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Lockheed Martin Corp." },
  NOC:  { rsiPeriod: 14, oversoldLevel: 45, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Northrop Grumman Corp." },
  KTOS: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Kratos Defense & Security" },

  // ── High-Beta Tech / Growth ──────────────────────────────────────────────────
  TSLA: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Tesla Inc." },
  AMD:  { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Advanced Micro Devices" },
  PLTR: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Palantir Technologies" },
  ARM:  { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Arm Holdings" },
  MU:   { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Micron Technology" },
  SHOP: { ...DEFAULT_CONFIG, takeProfitPct: 4.5,  stopLossPct: 14.0, name: "Shopify Inc." },
  UBER: { ...DEFAULT_CONFIG, takeProfitPct: 4.0,  stopLossPct: 13.0, name: "Uber Technologies" },
  RBLX: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Roblox Corp." },
  ROKU: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "Roku Inc." },
  INTC: { ...DEFAULT_CONFIG, takeProfitPct: 4.0,  stopLossPct: 12.0, name: "Intel Corp." },
  BABA: { ...DEFAULT_CONFIG, takeProfitPct: 4.5,  stopLossPct: 13.0, name: "Alibaba Group" },
  SOFI: { ...DEFAULT_CONFIG, takeProfitPct: 5.0,  stopLossPct: 15.0, name: "SoFi Technologies" },

  // ── Fintech / Payments ───────────────────────────────────────────────────────
  COIN: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 6.0,  stopLossPct: 18.0, name: "Coinbase Global" },
  HOOD: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 6.0,  stopLossPct: 18.0, name: "Robinhood Markets" },

  // ── High-Volatility / Speculative ────────────────────────────────────────────
  MSTR: { rsiPeriod: 14, oversoldLevel: 50, takeProfitPct: 8.0,  stopLossPct: 20.0, name: "MicroStrategy Inc." },
  RIVN: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 6.0,  stopLossPct: 18.0, name: "Rivian Automotive" },
  MARA: { rsiPeriod: 14, oversoldLevel: 51, takeProfitPct: 8.0,  stopLossPct: 20.0, name: "Marathon Digital Holdings" },

  // ── Space & Quantum ──────────────────────────────────────────────────────────
  ASTS: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 8.0,  stopLossPct: 20.0, name: "AST SpaceMobile" },
  RKLB: { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 7.0,  stopLossPct: 18.0, name: "Rocket Lab USA" },
  LUNR: { rsiPeriod: 14, oversoldLevel: 51, takeProfitPct: 8.0,  stopLossPct: 22.0, name: "Intuitive Machines" },
  RDW:  { rsiPeriod: 14, oversoldLevel: 49, takeProfitPct: 7.0,  stopLossPct: 20.0, name: "Redwire Corp." },
  MNTS: { rsiPeriod: 14, oversoldLevel: 51, takeProfitPct: 9.0,  stopLossPct: 25.0, name: "Momentus Inc." },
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
  if (totalTrades < 3) return { tier: 1, tierName: "Building" };
  if (winRate >= 85) return { tier: 5, tierName: "Apex" };
  if (winRate >= 75) return { tier: 4, tierName: "Elite" };
  if (winRate >= 65) return { tier: 3, tierName: "Proven" };
  if (winRate >= 50) return { tier: 2, tierName: "Rising" };
  return { tier: 1, tierName: "Building" };
}
