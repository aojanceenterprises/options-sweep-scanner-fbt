import { useAuth } from "@/lib/auth";

// ─── Free tier ticker list (10 core tickers) ─────────────────────────────────
export const FREE_TICKERS = [
  "AAPL", "TSLA", "NVDA", "META", "PLTR",
  "ORCL", "KTOS", "XLU", "CRM", "RKLB",
];

export function isFreeTicker(symbol: string): boolean {
  return FREE_TICKERS.includes(symbol);
}

// ─── Pro tier hook (backed by real auth) ─────────────────────────────────────

interface ProTierContextValue {
  isPro: boolean;
  setIsPro: (v: boolean) => void;
}

/** Drop-in replacement for the old demo context — now reads real auth tier. */
export function useProTier(): ProTierContextValue {
  const { user } = useAuth();
  const isPro = user?.tier === "pro";
  return {
    isPro,
    // setIsPro is a no-op now — tier is set by webhook, not by the user
    setIsPro: () => {},
  };
}

// ─── ProTierProvider is no longer needed (AuthProvider handles state) ─────────
// Kept as a transparent pass-through so existing import sites still compile.
export function ProTierProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
