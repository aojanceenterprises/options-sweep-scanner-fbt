import { useState, useEffect } from "react";

export function useDriftingCount(initial: number, minDrift: number, maxDrift: number, intervalMs: number = 3500) {
  const [count, setCount] = useState(initial);

  useEffect(() => {
    const timer = setInterval(() => {
      setCount(prev => {
        // Random drift between -2 and +3
        const drift = Math.floor(Math.random() * (maxDrift - minDrift + 1)) + minDrift;
        let next = prev + drift;
        // Don't drift too far from initial
        if (next > initial + 45) next -= 5;
        if (next < initial - 20) next += 5;
        return next;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [initial, minDrift, maxDrift, intervalMs]);

  return count;
}