import { useAuth, useIsVip, useHasFullAccess } from "@/lib/auth";

// ─── Free tier ticker list — hand-picked by live backtest win rate ────────────
// These 10 are the highest-performing tickers under the Big Dipper strategy
// (24-month backtest, new signal engine). Aggregate win rate: ~87%.
// Swap a ticker out only when its live win rate drops below 70%.
//
//  WMT  100% (5W/5T)   COST  100% (4W/4T)   GLD   100% (4W/4T)
//  META  87% (7W/8T)   KTOS   85% (11W/13T)  CRM    83% (10W/12T)
//  ORCL  83% (5W/6T)   XLF    80% (4W/5T)    JPM    78% (7W/9T)
//  ASTS  75% (12W/16T)
export const FREE_TICKERS = [
  "META", "KTOS", "CRM", "WMT",
  "COST", "GLD",  "ORCL", "XLF",
  "JPM",  "ASTS",
];

export function isFreeTicker(symbol: string): boolean {
  return FREE_TICKERS.includes(symbol);
}

// ─── Pro tier hook ────────────────────────────────────────────────────────────
// isPro = true for VIP features (pro + lifetime tiers).
// setIsPro is a no-op — tier is controlled by webhook.

interface ProTierContextValue {
  isPro: boolean;
  setIsPro: (v: boolean) => void;
}

export function useProTier(): ProTierContextValue {
  const isPro = useIsVip();
  return { isPro, setIsPro: () => {} };
}

// ─── Whether to show locked ticker cards ────────────────────────────────────
// Free-trial users see locked cards. Standard+ see everything.
export function useTickerLocked(symbol: string): boolean {
  const hasFullAccess = useHasFullAccess();
  const { user } = useAuth();
  // Only lock tickers for free-trial users
  if (!user || user.tier === "free") return !isFreeTicker(symbol);
  return false;
}

// Transparent pass-through — AuthProvider owns the state now
export function ProTierProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
