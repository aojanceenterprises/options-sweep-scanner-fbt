import { useState, useCallback } from "react";

const KEY = "bdt_daily_option_unlock";

function today(): string {
  return new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

function readUnlock(): { symbol: string; date: string } | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { symbol: string; date: string };
    if (parsed.date !== today()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Gives free/standard users one free options signal unlock per calendar day.
 * Stored in localStorage — resets automatically at midnight local time.
 */
export function useDailyUnlock() {
  const [unlock, setUnlock] = useState<{ symbol: string; date: string } | null>(readUnlock);

  const claimUnlock = useCallback((symbol: string) => {
    const entry = { symbol: symbol.toUpperCase(), date: today() };
    try { localStorage.setItem(KEY, JSON.stringify(entry)); } catch { /* private mode */ }
    setUnlock(entry);
  }, []);

  return { unlock, claimUnlock };
}
