export interface TickerConfig {
  rsiPeriod: number;
  oversoldLevel: number;
  takeProfitPct: number;
  stopLossPct: number;
  name: string;
}

const DEFAULT_CONFIG: Omit<TickerConfig, "name"> = {
  rsiPeriod: 14,
  oversoldLevel: 45,
  takeProfitPct: 3.0,
  stopLossPct: 10.0,
};

export const TICKER_CONFIGS: Record<string, TickerConfig> = {
  QQQ:  { rsiPeriod: 36, oversoldLevel: 45, takeProfitPct: 3.0,  stopLossPct: 10.0, name: "Invesco QQQ Trust" },
  SPY:  { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 3.5,  stopLossPct: 10.0, name: "SPDR S&P 500 ETF" },
  AAPL: { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 4.0,  stopLossPct: 15.0, name: "Apple Inc." },
  NVDA: { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "NVIDIA Corp." },
  IWM:  { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 2.2,  stopLossPct: 7.5,  name: "iShares Russell 2000 ETF" },
  MSFT: { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Microsoft Corp." },
  PGR:  { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Progressive Corp." },
  LLY:  { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 3.5,  stopLossPct: 12.0, name: "Eli Lilly and Co." },
  COST: { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 4.5,  stopLossPct: 16.0, name: "Costco Wholesale Corp." },
  WMT:  { rsiPeriod: 36, oversoldLevel: 45, takeProfitPct: 4.0,  stopLossPct: 17.0, name: "Walmart Inc." },
  XLB:  { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 3.5,  stopLossPct: 11.0, name: "Materials Select Sector SPDR" },
  KO:   { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Coca-Cola Co." },
  GOOG: { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 3.5,  stopLossPct: 14.0, name: "Alphabet Inc." },
  AMZN: { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 3.2,  stopLossPct: 13.0, name: "Amazon.com Inc." },
  GLD:  { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 5.0,  stopLossPct: 17.0, name: "SPDR Gold Shares" },
  XLY:  { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Consumer Discret. Select Sector SPDR" },
  XLV:  { rsiPeriod: 36, oversoldLevel: 40, takeProfitPct: 3.0,  stopLossPct: 12.0, name: "Health Care Select Sector SPDR" },
  XLC:  { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 1.0,  stopLossPct: 3.0,  name: "Comm. Services Select Sector SPDR" },
  XLU:  { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 3.0,  stopLossPct: 11.0, name: "Utilities Select Sector SPDR" },
  XLK:  { rsiPeriod: 36, oversoldLevel: 35, takeProfitPct: 3.0,  stopLossPct: 11.0, name: "Technology Select Sector SPDR" },
  TSLA: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Tesla Inc." },
  META: { ...DEFAULT_CONFIG, takeProfitPct: 4.0, stopLossPct: 12.0, name: "Meta Platforms Inc." },
  JPM:  { ...DEFAULT_CONFIG, takeProfitPct: 3.0, stopLossPct: 10.0, name: "JPMorgan Chase & Co." },
  V:    { ...DEFAULT_CONFIG, takeProfitPct: 3.0, stopLossPct: 10.0, name: "Visa Inc." },
  AMD:  { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Advanced Micro Devices" },
  PLTR: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Palantir Technologies" },
  CRWD: { ...DEFAULT_CONFIG, takeProfitPct: 4.5, stopLossPct: 14.0, name: "CrowdStrike Holdings" },
  SHOP: { ...DEFAULT_CONFIG, takeProfitPct: 4.5, stopLossPct: 14.0, name: "Shopify Inc." },
  NFLX: { ...DEFAULT_CONFIG, takeProfitPct: 4.0, stopLossPct: 13.0, name: "Netflix Inc." },
  CRM:  { ...DEFAULT_CONFIG, takeProfitPct: 3.5, stopLossPct: 12.0, name: "Salesforce Inc." },
  UBER: { ...DEFAULT_CONFIG, takeProfitPct: 4.0, stopLossPct: 13.0, name: "Uber Technologies" },
  ARM:  { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Arm Holdings" },
  MU:   { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Micron Technology" },
  SNOW: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Snowflake Inc." },
  DDOG: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Datadog Inc." },
  COIN: { ...DEFAULT_CONFIG, takeProfitPct: 6.0, stopLossPct: 18.0, name: "Coinbase Global" },
  SQ:   { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Block Inc." },
  MSTR: { ...DEFAULT_CONFIG, takeProfitPct: 8.0, stopLossPct: 20.0, name: "MicroStrategy Inc." },
  HOOD: { ...DEFAULT_CONFIG, takeProfitPct: 6.0, stopLossPct: 18.0, name: "Robinhood Markets" },
  INTC: { ...DEFAULT_CONFIG, takeProfitPct: 4.0, stopLossPct: 12.0, name: "Intel Corp." },
  BABA: { ...DEFAULT_CONFIG, takeProfitPct: 4.5, stopLossPct: 13.0, name: "Alibaba Group" },
  ZM:   { ...DEFAULT_CONFIG, takeProfitPct: 4.0, stopLossPct: 13.0, name: "Zoom Video Comm." },
  ROKU: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Roku Inc." },
  RBLX: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Roblox Corp." },
  SMCI: { ...DEFAULT_CONFIG, takeProfitPct: 6.0, stopLossPct: 18.0, name: "Super Micro Computer" },
  SOFI: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "SoFi Technologies" },
  RIVN: { ...DEFAULT_CONFIG, takeProfitPct: 6.0, stopLossPct: 18.0, name: "Rivian Automotive" },
  MARA: { ...DEFAULT_CONFIG, takeProfitPct: 8.0, stopLossPct: 20.0, name: "Marathon Digital Holdings" },
  // Space sector
  ASTS: { ...DEFAULT_CONFIG, takeProfitPct: 8.0, stopLossPct: 20.0, name: "AST SpaceMobile" },
  RKLB: { ...DEFAULT_CONFIG, takeProfitPct: 7.0, stopLossPct: 18.0, name: "Rocket Lab USA" },
  LUNR: { ...DEFAULT_CONFIG, takeProfitPct: 8.0, stopLossPct: 22.0, name: "Intuitive Machines" },
  RDW:  { ...DEFAULT_CONFIG, takeProfitPct: 7.0, stopLossPct: 20.0, name: "Redwire Corp." },
  KTOS: { ...DEFAULT_CONFIG, takeProfitPct: 5.0, stopLossPct: 15.0, name: "Kratos Defense & Security" },
  MNTS: { ...DEFAULT_CONFIG, takeProfitPct: 9.0, stopLossPct: 25.0, name: "Momentus Inc." },
  LMT:  { ...DEFAULT_CONFIG, takeProfitPct: 3.0, stopLossPct: 10.0, name: "Lockheed Martin Corp." },
  NOC:  { ...DEFAULT_CONFIG, takeProfitPct: 3.0, stopLossPct: 10.0, name: "Northrop Grumman Corp." },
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
  if (totalTrades < 5) return { tier: 1, tierName: "Building" };
  if (winRate >= 85) return { tier: 5, tierName: "Apex" };
  if (winRate >= 75) return { tier: 4, tierName: "Elite" };
  if (winRate >= 65) return { tier: 3, tierName: "Proven" };
  if (winRate >= 50) return { tier: 2, tierName: "Rising" };
  return { tier: 1, tierName: "Building" };
}
