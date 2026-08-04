import { useState, useEffect, useCallback } from "react";
import { Link } from "wouter";
import { Loader2, Zap, ArrowLeft, RefreshCw } from "lucide-react";
import { format, parseISO } from "date-fns";

// ── Types ──────────────────────────────────────────────────────────────────────
interface FlushContract {
  symbol: string;
  contractTicker: string;
  strike: number;
  expiry: string;
  dte: number;
  price: number;
  underlyingPrice: number;
  otmPct: number;
  openInterest: number;
  dayVolume: number;
}
interface FlushBoard { contracts: FlushContract[]; fetchedAt: string }

interface SymbolPulse {
  symbol: string;
  recentBigDrop: boolean;
  intradayFlush: boolean;
  pctBelowHigh: number;
  pctBelowIntradayHigh: number;
}
interface MarketPulse { flashReady: boolean; spy: SymbolPulse | null; qqq: SymbolPulse | null; fetchedAt: string }

// ── Price bands — cheap first, that's the point ────────────────────────────────
const BANDS = [
  { id: "bargain", label: "BARGAIN BIN",  sub: "$0.20 – $1.00 · max leverage lottos", min: 0.20, max: 1.00, accent: "emerald" },
  { id: "cheap",   label: "CHEAP SEATS",  sub: "$1.00 – $3.00 · sweet spot",          min: 1.00, max: 3.00, accent: "amber"  },
  { id: "prime",   label: "PRIME CUTS",   sub: "$3.00 – $8.00 · closer to the money", min: 3.00, max: 8.01, accent: "sky"    },
] as const;

const ACCENT: Record<string, { text: string; border: string; bg: string; bar: string }> = {
  emerald: { text: "text-emerald-400", border: "border-emerald-500/25", bg: "bg-emerald-500/6",  bar: "from-emerald-500/60" },
  amber:   { text: "text-amber-400",   border: "border-amber-500/25",   bg: "bg-amber-500/6",    bar: "from-amber-500/60"   },
  sky:     { text: "text-sky-400",     border: "border-sky-500/25",     bg: "bg-sky-500/6",      bar: "from-sky-500/60"     },
};

function symBadge(sym: string) {
  return sym === "SPY"
    ? "text-amber-400 border-amber-500/30 bg-amber-500/8"
    : "text-sky-400 border-sky-500/30 bg-sky-500/8";
}

// ── Pinned dip status ──────────────────────────────────────────────────────────
function DipStatusStrip({ pulse }: { pulse: MarketPulse | null }) {
  const cells = [pulse?.spy, pulse?.qqq].filter(Boolean) as SymbolPulse[];
  const anyIn   = cells.some((c) => c.recentBigDrop);
  const anyTrig = cells.some((c) => !c.recentBigDrop && c.intradayFlush);
  return (
    <div className={`sticky top-0 z-20 border-b backdrop-blur-md ${
      anyIn ? "border-emerald-500/30 bg-emerald-950/40" : anyTrig ? "border-emerald-500/20 bg-background/85" : "border-white/8 bg-background/85"
    }`}>
      <div className="max-w-6xl mx-auto px-5 py-2.5 flex items-center gap-4 flex-wrap">
        <span className="text-[10px] font-mono font-black tracking-widest text-muted-foreground/50">HUNTING THE DIP</span>
        {cells.map((c) => {
          const inFlush = c.recentBigDrop;
          const trig    = !inFlush && c.intradayFlush;
          return (
            <span key={c.symbol} className="inline-flex items-center gap-1.5">
              <span className={`text-[10px] font-mono font-black px-1 py-px border ${symBadge(c.symbol)}`}>{c.symbol}</span>
              {inFlush ? (
                <span className="text-[10px] font-mono font-black text-emerald-400 inline-flex items-center gap-1">
                  <span className="relative flex w-1.5 h-1.5">
                    <span className="dhf-pulse-ring absolute inline-flex w-full h-full rounded-full bg-emerald-500/50" />
                    <span className="relative inline-flex w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  </span>
                  ⚡ IN FLUSH ZONE
                </span>
              ) : trig ? (
                <span className="text-[10px] font-mono font-bold text-emerald-400/80">⚡ TRIGGER FIRED</span>
              ) : (
                <span className="text-[10px] font-mono text-muted-foreground/40">
                  WATCHING · {Math.abs(c.pctBelowHigh).toFixed(1)}% off high
                </span>
              )}
            </span>
          );
        })}
        <span className="ml-auto text-[9px] font-mono text-muted-foreground/30 hidden sm:block">
          {anyIn ? "DISCOUNT ZONE ACTIVE — DEALS BELOW ARE LIVE" : "BOARD STAYS STOCKED · FLUSH OR NOT"}
        </span>
      </div>
    </div>
  );
}

// ── Contract row ───────────────────────────────────────────────────────────────
function ContractRow({ c }: { c: FlushContract }) {
  return (
    <div className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] sm:grid-cols-[auto_1fr_auto_auto_auto_auto_auto] items-center gap-x-3 px-3 py-2 border-b border-white/4 hover:bg-white/3 transition-colors">
      <span className={`text-[10px] font-mono font-black px-1 py-px border ${symBadge(c.symbol)}`}>{c.symbol}</span>
      <span className="text-[12px] font-mono text-foreground/85 font-bold whitespace-nowrap">
        ${c.strike}c
        <span className="ml-2 text-[10px] font-normal text-muted-foreground/45">
          {format(parseISO(c.expiry), "MMM d")} · {c.dte}d
        </span>
      </span>
      <span className="text-[13px] font-mono font-black text-foreground text-right tabular-nums">${c.price.toFixed(2)}</span>
      <span className="text-[10px] font-mono text-muted-foreground/50 text-right tabular-nums whitespace-nowrap">+{c.otmPct.toFixed(1)}%</span>
      <span className="hidden sm:block text-[10px] font-mono text-muted-foreground/40 text-right tabular-nums">OI {c.openInterest.toLocaleString()}</span>
      <span className="text-[10px] font-mono text-muted-foreground/40 text-right tabular-nums">VOL {c.dayVolume.toLocaleString()}</span>
      <span className="hidden sm:block text-[9px] font-mono text-muted-foreground/25 text-right">100x = ${(c.price * 100).toFixed(0)}</span>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function FlushDiscounts() {
  const [board, setBoard]   = useState<FlushBoard | null>(null);
  const [pulse, setPulse]   = useState<MarketPulse | null>(null);
  const [loading, setLoading] = useState(true);
  const [symFilter, setSymFilter] = useState<"ALL" | "SPY" | "QQQ">("ALL");

  const load = useCallback(async () => {
    try {
      const [bRes, pRes] = await Promise.all([
        fetch(`/api/discount-options/flush-board`),
        fetch(`/api/discount-options/market-pulse`),
      ]);
      if (bRes.ok) {
        const b = await bRes.json();
        if (Array.isArray(b?.contracts)) setBoard(b);
      }
      if (pRes.ok) {
        const p = await pRes.json();
        if (p && (p.spy || p.qqq)) setPulse(p);
      }
    } catch { /* keep last data */ }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 120_000); // matches 2-min server cache
    return () => clearInterval(id);
  }, [load]);

  const contracts = (board?.contracts ?? []).filter((c) => symFilter === "ALL" || c.symbol === symFilter);

  return (
    <div className="min-h-screen">
      <DipStatusStrip pulse={pulse} />

      <div className="max-w-6xl mx-auto px-5 py-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
          <div>
            <Link href="/" className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground/70 mb-2 transition-colors">
              <ArrowLeft className="w-3 h-3" /> WAR ROOM
            </Link>
            <h1 className="text-3xl font-black tracking-tight flex items-center gap-2">
              <Zap className="w-6 h-6 text-amber-400" /> Flush Discounts
            </h1>
            <p className="text-[11px] font-mono text-muted-foreground/50 mt-1">
              Live SPY & QQQ calls · $0.20 – $8.00 · 7–35 days out · no 0DTEs · liquid contracts only
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(["ALL", "SPY", "QQQ"] as const).map((s) => (
              <button key={s} onClick={() => setSymFilter(s)}
                className={`px-2.5 py-1 text-[10px] font-mono font-black tracking-wider border transition-colors ${
                  symFilter === s
                    ? "text-amber-400 border-amber-500/40 bg-amber-500/10"
                    : "text-muted-foreground/40 border-white/8 hover:text-muted-foreground/70"
                }`}>
                {s}
              </button>
            ))}
            <button onClick={() => { setLoading(true); load(); }}
              className="p-1.5 border border-white/8 text-muted-foreground/40 hover:text-muted-foreground/80 transition-colors" title="Refresh">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {loading && !board ? (
          <div className="flex items-center justify-center py-24 text-muted-foreground/40">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            <span className="text-[11px] font-mono">PULLING THE CHAIN…</span>
          </div>
        ) : contracts.length === 0 ? (
          <div className="border border-white/8 py-16 text-center">
            <p className="text-[11px] font-mono text-muted-foreground/40">NO CONTRACTS IN RANGE RIGHT NOW — CHECK BACK AT THE OPEN</p>
          </div>
        ) : (
          <div className="space-y-6">
            {BANDS.map((band) => {
              const rows = contracts.filter((c) => c.price >= band.min && c.price < band.max);
              if (!rows.length) return null;
              const a = ACCENT[band.accent];
              return (
                <div key={band.id} className={`border ${a.border} overflow-hidden`}>
                  <div className={`px-3 py-2 ${a.bg} border-b ${a.border} flex items-center gap-3 relative overflow-hidden`}>
                    <div className={`absolute inset-y-0 left-0 w-24 bg-gradient-to-r ${a.bar} to-transparent opacity-15`} />
                    <span className={`text-[11px] font-mono font-black tracking-widest ${a.text} relative`}>{band.label}</span>
                    <span className="text-[9px] font-mono text-muted-foreground/40 relative">{band.sub}</span>
                    <span className="ml-auto text-[9px] font-mono text-muted-foreground/30 relative">{rows.length} contracts</span>
                  </div>
                  <div className="max-h-[340px] overflow-y-auto">
                    {rows.map((c) => <ContractRow key={c.contractTicker} c={c} />)}
                  </div>
                </div>
              );
            })}
            {board && (
              <p className="text-[9px] font-mono text-muted-foreground/25 text-right">
                CHAIN SNAPSHOT · {format(parseISO(board.fetchedAt), "h:mm:ss a")} · REFRESHES EVERY 2 MIN
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
