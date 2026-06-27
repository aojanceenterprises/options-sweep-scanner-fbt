import { useEffect, useState } from "react";

export interface Countdown {
  minutes: number;
  seconds: number;
  totalMs: number;
  done: boolean;
}

/**
 * Ticks every second toward `deadline` (a Date.now() timestamp). Returns zeroed,
 * not-done values when `deadline` is null so callers can render nothing pre-drop.
 */
export function useCountdown(deadline: number | null): Countdown {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline == null) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline]);

  if (deadline == null) {
    return { minutes: 0, seconds: 0, totalMs: 0, done: false };
  }

  const totalMs = Math.max(0, deadline - now);
  const totalSec = Math.floor(totalMs / 1000);
  return {
    minutes: Math.floor(totalSec / 60),
    seconds: totalSec % 60,
    totalMs,
    done: totalMs <= 0,
  };
}
