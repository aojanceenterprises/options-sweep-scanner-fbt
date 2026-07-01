import { useCallback, useState } from "react";

const KEY = "bdt_alerts_muted";

function readMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Reads the mute flag directly from storage, bypassing React state.
 * Used by the live-alert engine at the moment a chime fires so it always
 * reflects the latest toggle, even though it lives in a different hook
 * instance than the UI toggle button (two independent useState calls would
 * otherwise go stale relative to each other).
 */
export function isAlertsMuted(): boolean {
  return readMuted();
}

/**
 * Persisted mute toggle for the live in-dashboard alert popups/sounds.
 * Sound defaults ON (the alerts are meant to feel exciting), but users can
 * mute at any time — this is required, not optional, per product direction.
 */
export function useAlertSettings() {
  const [muted, setMutedState] = useState<boolean>(readMuted);

  const setMuted = useCallback((value: boolean) => {
    setMutedState(value);
    try {
      localStorage.setItem(KEY, value ? "1" : "0");
    } catch {
      // private browsing / storage disabled — in-memory only for this session
    }
  }, []);

  const toggleMuted = useCallback(() => {
    setMuted(!readMuted());
  }, [setMuted]);

  return { muted, setMuted, toggleMuted };
}
