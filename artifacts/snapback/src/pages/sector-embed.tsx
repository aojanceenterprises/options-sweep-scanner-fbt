import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { SectorHeatmap } from "@/components/sector-heatmap";

function AutoHeight() {
  useEffect(() => {
    const getH = () =>
      Math.max(
        document.body.scrollHeight,
        document.body.offsetHeight,
        document.documentElement.scrollHeight,
        document.documentElement.offsetHeight,
      );
    const send = () =>
      window.parent.postMessage({ bdt_height: getH() }, "*");
    // Send immediately, then again after a short delay to catch async renders
    send();
    const t1 = setTimeout(send, 500);
    const t2 = setTimeout(send, 1500);
    const t3 = setTimeout(send, 3000);
    const ro = new ResizeObserver(send);
    ro.observe(document.documentElement);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      ro.disconnect();
    };
  }, []);
  return null;
}

interface EmbedInsight {
  stocks: string[];
  hasActive: boolean;
  overview: string;
  updatedAt: string;
}

function useEmbedInsight() {
  return useQuery<EmbedInsight>({
    queryKey: ["embed-insight"],
    queryFn: async () => {
      const res = await fetch("/api/snapback/embed-insight");
      if (!res.ok) throw new Error("fetch failed");
      return res.json() as Promise<EmbedInsight>;
    },
    staleTime: 30 * 60 * 1000,
    retry: false,
  });
}

const CTA_URL =
  "https://www.findbettertrades.com/vote-now-bdt" +
  "?aff=7101e814b48f2f39d846f83a1847d6c2ddf76e9d3306df9fcb61be9fab4b912c" +
  "&utm_source=fbt_blog&utm_medium=embed&utm_campaign=sector_radar";

const qc = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

function InsightPanel() {
  const { data, isLoading } = useEmbedInsight();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-white/5 bg-white/[0.03] px-4 py-3 space-y-3 animate-pulse">
        <div className="h-3 w-32 bg-white/10 rounded" />
        <div className="flex gap-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-6 w-14 bg-white/10 rounded-md" />
          ))}
        </div>
        <div className="space-y-1.5">
          <div className="h-2.5 bg-white/10 rounded w-full" />
          <div className="h-2.5 bg-white/10 rounded w-5/6" />
          <div className="h-2.5 bg-white/10 rounded w-4/6" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-4 py-3 space-y-3">
      {/* Stocks row */}
      {data.stocks.length > 0 && (
        <div className="space-y-1.5">
          <div className="font-mono text-[9px] font-bold tracking-widest text-cyan-400/60 uppercase">
            {data.hasActive ? "Active Setups" : "Recent Setups"}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {data.stocks.map((sym) => (
              <span
                key={sym}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/25 bg-cyan-950/30 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300"
              >
                {data.hasActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0" />
                )}
                {sym}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Overview */}
      <div className="space-y-1">
        <div className="font-mono text-[9px] font-bold tracking-widest text-muted-foreground/40 uppercase">
          Market Read
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground/70">
          {data.overview}
        </p>
      </div>
    </div>
  );
}

export default function SectorEmbed() {
  return (
    <QueryClientProvider client={qc}>
      <AutoHeight />
      {/* overflow-hidden prevents the iframe scrollbar */}
      <div className="bg-[#0a0f1e] text-foreground font-sans overflow-hidden">
        <div className="px-3 py-3 space-y-3">

          {/* Branding strip */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold tracking-widest text-cyan-400">
                BIG DIPPER TRADING
              </span>
              <span className="font-mono text-[9px] text-muted-foreground/50 tracking-widest">
                · LIVE SECTOR RADAR
              </span>
            </div>
            <span className="font-mono text-[9px] text-muted-foreground/40 tracking-widest">
              AUTO-REFRESHES EVERY 5 MIN
            </span>
          </div>

          {/* Compact sector grid */}
          <SectorHeatmap compact />

          {/* Insight panel: active stocks + market overview */}
          <InsightPanel />

          {/* Spacer */}
          <div className="h-1" />

          {/* CTA strip */}
          <a
            href={CTA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-4 rounded-xl border border-cyan-500/30 bg-cyan-950/30 px-4 py-3 hover:border-cyan-400/50 hover:bg-cyan-950/50 transition-all group"
          >
            <div className="min-w-0">
              <div className="font-mono text-[9px] font-bold tracking-widest text-cyan-400/70 mb-0.5">
                FREE ACCESS · LIMITED SPOTS
              </div>
              <div className="font-bold text-sm text-white leading-snug">
                Want alerts when a sector hits the Dip Zone?
              </div>
              <div className="text-[11px] text-muted-foreground/60 mt-0.5">
                Get free access to Big Dipper signals — real-time Snapback setups across 45+ tickers.
              </div>
            </div>
            <div className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 font-bold text-xs text-[#0a0f1e] shadow-lg shadow-cyan-500/30 group-hover:bg-cyan-400 transition-colors whitespace-nowrap">
              Get Free Access
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
              </svg>
            </div>
          </a>

          {/* Footer */}
          <div className="text-center font-mono text-[9px] text-muted-foreground/25 tracking-widest pb-1">
            POWERED BY FINDBETTERTRADES.COM · DATA UPDATES EVERY 30 MIN
          </div>
        </div>
      </div>
    </QueryClientProvider>
  );
}
