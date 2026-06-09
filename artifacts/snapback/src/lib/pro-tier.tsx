import { createContext, useContext, useState, useEffect } from "react";

// ─── Free tier ticker list (10 core tickers) ─────────────────────────────────
export const FREE_TICKERS = [
  "AAPL", "TSLA", "NVDA", "META", "PLTR",
  "ORCL", "KTOS", "XLU", "CRM", "RKLB",
];

export function isFreeTicker(symbol: string): boolean {
  return FREE_TICKERS.includes(symbol);
}

// ─── Pro context ──────────────────────────────────────────────────────────────

interface ProTierContextValue {
  isPro: boolean;
  setIsPro: (v: boolean) => void;
}

const ProTierContext = createContext<ProTierContextValue>({
  isPro: false,
  setIsPro: () => {},
});

const STORAGE_KEY = "bdt_pro_tier";

export function ProTierProvider({ children }: { children: React.ReactNode }) {
  const [isPro, setIsProState] = useState<boolean>(() => {
    try { return localStorage.getItem(STORAGE_KEY) === "true"; } catch { return false; }
  });

  const setIsPro = (v: boolean) => {
    setIsProState(v);
    try { localStorage.setItem(STORAGE_KEY, String(v)); } catch {}
  };

  // Expose on window so the demo unlock button works from anywhere
  useEffect(() => {
    (window as any).__bdtSetPro = setIsPro;
  }, []);

  return (
    <ProTierContext.Provider value={{ isPro, setIsPro }}>
      {children}
    </ProTierContext.Provider>
  );
}

export function useProTier() {
  return useContext(ProTierContext);
}
