import { useEffect, useRef } from "react";
import {
  useListSignals,
  useListTickers,
  getListSignalsQueryKey,
  getListTickersQueryKey,
  type Signal,
  type TickerStatus,
} from "@workspace/api-client-react";
import { useIsVip, useHasFullAccess, useHasAccess } from "@/lib/auth";
import { isAlertsMuted } from "@/hooks/use-alert-settings";
import { useWeeklyAlertTaste } from "@/hooks/use-weekly-alert-taste";
import { toast } from "@/hooks/use-toast";
import { playChime } from "@/lib/chime";

const WEEKLY_TASTE_LIMIT = 3;
const BIG_MOVER_THRESHOLD = 5; // % — only positive day moves alert
const SIGNALS_POLL_MS = 30_000;
const TICKERS_POLL_MS = 60_000;
// Only surface one alert per poll tick so the dashboard never floods with a
// wall of popups (e.g. at the 9:30 open when many things change at once).
// If several events land in the same tick, priority picks the most
// important one to show now; the rest are marked seen and not re-shown
// later (an intentional trade-off — a backlog queue would let a quiet
// afternoon suddenly replay a pile of missed morning alerts, which is its
// own kind of spam).
const MAX_EVENTS_PER_TICK = 1;
const KIND_PRIORITY: Record<AlertKind, number> = { win: 3, loss: 3, entry: 2, mover: 1 };

type AlertKind = "entry" | "win" | "loss" | "mover";

interface AlertEvent {
  kind: AlertKind;
  title: string;
  description: string;
}

function fmtPct(n: number): string {
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

/**
 * Global live-alert engine: polls signals + tickers, diffs against the
 * previously-seen snapshot, and pops a toast (+ chime) for genuinely NEW
 * events only — never on cold load. Mounted once in the app layout so it
 * fires regardless of which page the user is on.
 *
 * Access tiers:
 *  - VIP (pro/lifetime): every event type, unlimited.
 *  - Standard (2-year): entry + big-mover only, capped at a few per week
 *    (mirrors the existing weekly ticker-peek taste), then an upgrade nudge.
 *  - Free / no access: no live alerts.
 */
export function useLiveAlerts(): void {
  const hasAccess = useHasAccess();
  const isVip = useIsVip();
  const hasFullAccess = useHasFullAccess();
  const isStandardOnly = hasFullAccess && !isVip;

  const taste = useWeeklyAlertTaste(WEEKLY_TASTE_LIMIT);

  const { data: signals } = useListSignals(
    {},
    {
      query: {
        queryKey: getListSignalsQueryKey({}),
        refetchInterval: hasAccess ? SIGNALS_POLL_MS : false,
        enabled: hasAccess,
      },
    },
  );

  const { data: tickers } = useListTickers({
    query: {
      queryKey: getListTickersQueryKey(),
      refetchInterval: hasAccess ? TICKERS_POLL_MS : false,
      enabled: hasAccess,
    },
  });

  // symbol/id -> last-seen status, so we only alert on genuine transitions.
  const seenSignalStatus = useRef<Map<string, Signal["status"]> | null>(null);
  // symbols already alerted as a "big mover" today (reset when the date changes).
  const seenMovers = useRef<{ date: string; symbols: Set<string> }>({ date: "", symbols: new Set() });
  const primed = useRef(false);

  // Fires the single highest-priority candidate event of a tick, applying
  // tier gating. Returns true if something was actually shown (so callers
  // can decide whether to still mark lower-priority candidates as seen).
  function emitBest(candidates: AlertEvent[]): void {
    if (candidates.length === 0) return;
    const best = [...candidates].sort((a, b) => KIND_PRIORITY[b.kind] - KIND_PRIORITY[a.kind])[0];
    const kind = best.kind;

    // Gating: VIP sees everything; Standard sees entry + mover only, rationed.
    if (!isVip) {
      if (kind === "win" || kind === "loss") return; // trade close = VIP-only
      if (isStandardOnly) {
        if (!taste.canUse) {
          if (!taste.cappedNotified) {
            toast({
              title: "🔒 You've used this week's alerts",
              description: "Upgrade to VIP for unlimited real-time trade alerts.",
            });
            taste.markCappedNotified();
          }
          return;
        }
        taste.consume();
      } else if (!hasFullAccess) {
        return; // free tier — no live alerts
      }
    }

    toast({ title: best.title, description: best.description });
    playChime(kind, isAlertsMuted());
  }

  useEffect(() => {
    if (!signals) return;

    const nextStatus = new Map<string, Signal["status"]>();
    for (const s of signals) nextStatus.set(s.id, s.status);

    if (!seenSignalStatus.current) {
      // Cold start — record the baseline, never alert on what's already there.
      seenSignalStatus.current = nextStatus;
      return;
    }

    const prevStatus = seenSignalStatus.current;
    const candidates: AlertEvent[] = [];

    for (const s of signals) {
      const prev = prevStatus.get(s.id);

      if (prev === undefined && s.status === "active") {
        candidates.push({
          kind: "entry",
          title: "🎯 New Signal Fired",
          description: `${s.symbol} — entry $${s.entryPrice.toFixed(2)} · target $${s.takeProfit.toFixed(2)}`,
        });
      } else if (prev === "active" && s.status === "won") {
        candidates.push({
          kind: "win",
          title: `✅ ${s.symbol} hit target`,
          description: `Closed ${fmtPct(s.pnlPercent ?? 0)} — nice one.`,
        });
      } else if (prev === "active" && s.status === "lost") {
        candidates.push({
          kind: "loss",
          title: `${s.symbol} stopped out`,
          description: `Closed ${fmtPct(s.pnlPercent ?? 0)}.`,
        });
      }
    }

    // At most one event shown per tick; if several fired, priority
    // (close > entry) picks the one that matters most — see MAX_EVENTS_PER_TICK.
    emitBest(candidates);

    seenSignalStatus.current = nextStatus;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signals]);

  useEffect(() => {
    if (!tickers) return;

    const todayKey = new Date().toLocaleDateString("en-CA");
    if (seenMovers.current.date !== todayKey) {
      seenMovers.current = { date: todayKey, symbols: new Set() };
    }

    if (!primed.current) {
      // Cold start — don't alert on movers that were already big when the tab opened.
      primed.current = true;
      for (const t of tickers as TickerStatus[]) {
        if (t.changePercent >= BIG_MOVER_THRESHOLD) seenMovers.current.symbols.add(t.symbol);
      }
      return;
    }

    const movers = seenMovers.current.symbols;
    const candidates: AlertEvent[] = [];
    for (const t of tickers as TickerStatus[]) {
      if (movers.has(t.symbol)) continue;
      if (t.changePercent < BIG_MOVER_THRESHOLD) continue;
      movers.add(t.symbol); // mark seen immediately, even if not the one shown this tick
      candidates.push({
        kind: "mover",
        title: `🚀 Big move: ${t.symbol}`,
        description: `${t.symbol} is up ${fmtPct(t.changePercent)} today.`,
      });
    }

    emitBest(candidates);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickers]);
}
