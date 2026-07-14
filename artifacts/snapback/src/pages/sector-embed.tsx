import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { SectorHeatmap } from "@/components/sector-heatmap";

function sendHeight() {
  const h = Math.max(
    document.body.scrollHeight,
    document.body.offsetHeight,
    document.documentElement.scrollHeight,
    document.documentElement.offsetHeight,
  );
  window.parent.postMessage({ bdt_height: h }, "*");
}

function AutoHeight() {
  useEffect(() => {
    sendHeight();
    const t1 = setTimeout(sendHeight, 500);
    const t2 = setTimeout(sendHeight, 1500);
    const t3 = setTimeout(sendHeight, 3000);
    const t4 = setTimeout(sendHeight, 6000);
    const ro = new ResizeObserver(sendHeight);
    ro.observe(document.documentElement);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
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
  "&utm_campaign=bigdipper&utm_source=fbt-blg&utm_medium=sup";

const qc = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

function InsightPanel() {
  const { data, isLoading } = useEmbedInsight();

  // Fire height update once data lands so the iframe expands to fit the panel
  useEffect(() => {
    if (!data) return;
    sendHeight();
    const t = setTimeout(sendHeight, 200);
    return () => clearTimeout(t);
  }, [data]);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-white/5 bg-white/[0.03] px-4 py-3 space-y-2.5 animate-pulse">
        <div className="flex items-center gap-2">
          <div className="h-6 w-16 bg-white/10 rounded-md" />
          <div className="h-6 w-10 bg-white/5 rounded-md" />
          <div className="h-6 w-10 bg-white/5 rounded-md" />
          <div className="ml-auto h-7 w-36 bg-cyan-950/40 rounded-lg" />
        </div>
        <div className="h-2.5 bg-white/10 rounded w-5/6" />
        <div className="h-2.5 bg-white/10 rounded w-4/6" />
      </div>
    );
  }

  if (!data || data.stocks.length === 0) return null;

  const teaser = data.stocks[0];
  const locked = data.stocks.slice(1);
  const total = data.stocks.length;

  return (
    <div className="rounded-xl border border-cyan-500/15 bg-cyan-950/20 px-4 py-3 space-y-2.5">
      {/* Teaser row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="font-mono text-[10px] font-bold tracking-widest text-cyan-400/60 uppercase shrink-0">
          {data.hasActive ? "Live Setup" : "Recent Setup"}
        </div>

        {/* 1 visible ticker */}
        <span className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-950/50 px-3 py-1.5 font-mono text-sm font-bold text-cyan-200 shrink-0">
          {data.hasActive && (
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shrink-0" />
          )}
          {teaser}
        </span>

        {/* Locked previews */}
        {locked.length > 0 && (
          <div className="flex items-center gap-1.5">
            {locked.slice(0, 3).map((_, i) => (
              <span
                key={i}
                className="inline-flex items-center rounded-md border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-sm font-bold text-transparent select-none blur-[3px]"
                aria-hidden
              >
                XXXX
              </span>
            ))}
            {locked.length > 3 && (
              <span className="font-mono text-xs text-muted-foreground/50">
                +{locked.length - 3} more
              </span>
            )}
          </div>
        )}

        {/* CTA button */}
        <a
          href={CTA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 font-bold text-xs text-[#0a0f1e] shadow-lg shadow-cyan-500/30 hover:bg-cyan-400 transition-colors whitespace-nowrap"
        >
          Get all {total} setups free
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
          </svg>
        </a>
      </div>

      {/* Market read */}
      <p className="text-xs leading-relaxed text-muted-foreground/65 border-t border-white/5 pt-2.5">
        {data.overview}
      </p>
    </div>
  );
}

export default function SectorEmbed() {
  return (
    <QueryClientProvider client={qc}>
      <AutoHeight />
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

          {/* Insight panel: teaser setup + locked + market overview */}
          <InsightPanel />

          {/* Footer */}
          <div className="text-center font-mono text-[9px] text-muted-foreground/25 tracking-widest pb-1">
            POWERED BY FINDBETTERTRADES.COM · DATA UPDATES EVERY 30 MIN
          </div>
        </div>
      </div>
    </QueryClientProvider>
  );
}
