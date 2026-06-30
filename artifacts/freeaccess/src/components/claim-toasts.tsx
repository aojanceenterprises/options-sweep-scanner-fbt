import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";

/**
 * Post-drop social proof: small "someone just claimed" toasts that pop in the
 * bottom-left while the offer is live. Pure curated, LINK-FREE content (never the
 * model) — so this can't leak the access URL. Only ever mounted with
 * `active = linkDropped`, consistent with "the room only reacts once the offer
 * actually exists". Real member names (first + last initial) are fetched from
 * /api/webinar/member-names and mixed with the curated pool.
 */

const FALLBACK_NAMES = [
  "Marcus", "Diane", "Ty", "Priya", "Greg", "Sandra", "Hassan", "Kev", "Megan",
  "Renee", "Linda", "Carlos", "Brenda", "Tom", "Janet", "Mike", "Ashley", "Derek",
  "Sarah", "Chris", "Robert", "Lauren", "Nick", "Karen", "Dwayne", "Maria",
  "Steve", "Gail", "Tony", "Yvette", "Frank", "Nadia",
];

const LOCATIONS = [
  "Ohio", "Texas", "Florida", "Arizona", "Georgia", "Michigan", "Colorado",
  "Nevada", "Tennessee", "Indiana", "Oregon", "Virginia", "Missouri", "Alabama",
  "Kentucky", "Wisconsin", "Minnesota", "Oklahoma", "Iowa", "Kansas",
  "North Carolina", "South Carolina", "Pennsylvania", "New Jersey",
];

type ClaimKind = "free" | "twoYear" | "vip" | "lifetime";

// Weighted pool — free shows up sometimes, the big-ticket claims dominate.
const WEIGHTED: ClaimKind[] = [
  "free", "free",
  "twoYear", "twoYear", "twoYear", "twoYear",
  "vip", "vip", "vip", "vip",
  "lifetime", "lifetime", "lifetime",
];

interface Toast {
  id: string;
  name: string;
  loc: string;
  kind: ClaimKind;
}

function claimText(kind: ClaimKind): { text: string; tag: string; tone: string } {
  switch (kind) {
    case "free":
      return { text: "claimed 30 days free", tag: "FREE", tone: "text-primary" };
    case "twoYear":
      return { text: "locked in the 2-year deal", tag: "2-YEAR", tone: "text-emerald-300" };
    case "vip":
      return { text: "just grabbed VIP", tag: "VIP", tone: "text-amber-300" };
    case "lifetime":
      return { text: "went LIFETIME", tag: "LIFETIME", tone: "text-fuchsia-300" };
  }
}

export function ClaimToasts({ active }: { active: boolean }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const removalTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const namePool = useRef<string[]>(FALLBACK_NAMES);

  // Fetch real member names once when the offer goes live and blend with fallback pool.
  useEffect(() => {
    if (!active) return;
    fetch("/api/webinar/member-names")
      .then(r => r.ok ? r.json() : { names: [] })
      .then((d: { names: string[] }) => {
        if (d.names && d.names.length > 0) {
          // Mix: ~60% real names, 40% curated fallback, shuffled
          const combined = [...d.names, ...d.names, ...FALLBACK_NAMES]
            .sort(() => Math.random() - 0.5);
          namePool.current = combined;
        }
      })
      .catch(() => { /* stay on fallback */ });
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let nextTimer: ReturnType<typeof setTimeout>;

    const push = () => {
      if (cancelled) return;
      const kind = WEIGHTED[Math.floor(Math.random() * WEIGHTED.length)];
      const pool = namePool.current;
      const name = pool[Math.floor(Math.random() * pool.length)];
      const loc = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)];
      const id = Math.random().toString(36).slice(2, 9);

      // keep at most 3 on screen
      setToasts((prev) => [...prev.slice(-2), { id, name, loc, kind }]);

      const rm = setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        removalTimers.current = removalTimers.current.filter((x) => x !== rm);
      }, 5500);
      removalTimers.current.push(rm);

      nextTimer = setTimeout(push, 6000 + Math.random() * 6000);
    };

    const first = setTimeout(push, 3500);

    return () => {
      cancelled = true;
      clearTimeout(first);
      clearTimeout(nextTimer);
      removalTimers.current.forEach(clearTimeout);
      removalTimers.current = [];
    };
  }, [active]);

  if (!active || toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-50 flex flex-col gap-2 w-[min(19rem,calc(100vw-2rem))]">
      {toasts.map((t) => {
        const c = claimText(t.kind);
        return (
          <div
            key={t.id}
            className="animate-in slide-in-from-left-4 fade-in duration-300 flex items-center gap-3 rounded-xl border border-white/10 bg-card/90 px-3.5 py-2.5 shadow-2xl backdrop-blur-md"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs text-white/85">
                <span className="font-bold text-white">{t.name}</span>
                <span className="text-white/50"> from {t.loc} </span>
                <span className={`font-semibold ${c.tone}`}>{c.text}</span>
              </div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-white/35">
                just now
              </div>
            </div>
            <span className={`shrink-0 rounded-full border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[9px] font-bold tracking-widest ${c.tone}`}>
              {c.tag}
            </span>
          </div>
        );
      })}
    </div>
  );
}
