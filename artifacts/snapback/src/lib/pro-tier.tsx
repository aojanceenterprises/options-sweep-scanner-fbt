import { useAuth, useIsVip, useHasFullAccess } from "@/lib/auth";

// ─── Free tier ticker list (10 core tickers) ─────────────────────────────────
// Free-trial users see only these. Standard/Pro/Lifetime see all 40+.
export const FREE_TICKERS = [
  "AAPL", "TSLA", "NVDA", "META", "PLTR",
  "ORCL", "KTOS", "XLU", "CRM", "RKLB",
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
