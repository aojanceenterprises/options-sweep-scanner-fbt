import { useEffect, useState } from "react";

/**
 * A simulated "free spots left" counter (same spirit as the drifting viewer
 * count). Once `active`, it ticks DOWN by one at random intervals and floors at
 * `floor` so it never hits zero. State persists if `active` toggles.
 */
export function useSpotsRemaining(active: boolean, start: number, floor: number) {
  const [spots, setSpots] = useState(start);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const schedule = () => {
      timer = setTimeout(() => {
        if (cancelled) return;
        setSpots((prev) => (prev > floor ? prev - 1 : prev));
        schedule();
      }, 9000 + Math.random() * 14000);
    };
    schedule();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, floor]);

  return spots;
}
