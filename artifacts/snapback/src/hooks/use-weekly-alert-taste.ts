import { useCallback, useState } from "react";

const KEY = "bdt_weekly_alert_taste";

/** Returns the YYYY-MM-DD of the most recent Sunday (local time). Resets weekly. */
function weekKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return d.toLocaleDateString("en-CA");
}

interface TasteStore {
  count: number;
  date: string;
  cappedNotified?: boolean;
}

function readStore(): TasteStore | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TasteStore;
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
 * Weekly "taste" of live in-dashboard alerts for Standard (2-year) users —
 * mirrors the existing weekly ticker-peek pattern (bdt_weekly_option_unlock):
 * a limited number of real alerts per week, then an upgrade nudge, resetting
 * every Sunday. VIP (pro/lifetime) users bypass this entirely (unlimited).
 */
export function useWeeklyAlertTaste(limit: number) {
  const [store, setStore] = useState<TasteStore | null>(readStore);

  const used = store?.date === weekKey() ? store.count : 0;
  const remaining = Math.max(0, limit - used);
  const canUse = remaining > 0;
  const cappedNotified = (store?.date === weekKey() ? store.cappedNotified : false) ?? false;

  const consume = useCallback(() => {
    setStore((prev) => {
      const base = prev?.date === weekKey() ? prev : { count: 0, date: weekKey() };
      const next: TasteStore = { ...base, count: base.count + 1 };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // private browsing / storage disabled
      }
      return next;
    });
  }, []);

  const markCappedNotified = useCallback(() => {
    setStore((prev) => {
      const base = prev?.date === weekKey() ? prev : { count: limit, date: weekKey() };
      const next: TasteStore = { ...base, cappedNotified: true };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // private browsing / storage disabled
      }
      return next;
    });
  }, [limit]);

  return { used, remaining, canUse, limit, consume, cappedNotified, markCappedNotified };
}
