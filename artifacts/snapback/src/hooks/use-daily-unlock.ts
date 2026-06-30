import { useState, useCallback } from "react";

const KEY = "bdt_weekly_option_unlock";

/** Returns the YYYY-MM-DD of the most recent Sunday (local time). Resets weekly. */
function weekKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay()); // back to Sunday
  return d.toLocaleDateString("en-CA");
}

interface UnlockStore {
  symbols: string[];
  date: string;
}

function readStore(): UnlockStore | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UnlockStore;
    if (parsed.date !== weekKey()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Daily options signal unlock for free/standard users.
 * `limit` controls how many tickers they can peek per day (1 for free, 3 for 2-year).
 * Resets automatically at midnight local time. Stored in localStorage.
 */
export function useDailyUnlock(limit: number) {
  const [store, setStore] = useState<UnlockStore | null>(readStore);

  const unlockedSymbols = store?.symbols ?? [];
  const unlocksUsed     = unlockedSymbols.length;
  const unlocksLeft     = Math.max(0, limit - unlocksUsed);
  const canUnlockMore   = unlocksLeft > 0;

  const isUnlocked = useCallback(
    (symbol: string) => unlockedSymbols.includes(symbol.toUpperCase()),
    [unlockedSymbols],
  );

  const claimUnlock = useCallback((symbol: string) => {
    const sym = symbol.toUpperCase();
    setStore(prev => {
      const existing = prev?.date === weekKey() ? prev.symbols : [];
      if (existing.includes(sym)) return prev; // already unlocked
      const next: UnlockStore = { symbols: [...existing, sym], date: weekKey() };
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);

  return { isUnlocked, claimUnlock, canUnlockMore, unlocksLeft, unlocksUsed, limit };
}
