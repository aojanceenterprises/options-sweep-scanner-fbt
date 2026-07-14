import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { SectorHeatmap } from "@/components/sector-heatmap";

function AutoHeight() {
  useEffect(() => {
    const send = () =>
      window.parent.postMessage({ bdt_height: document.body.scrollHeight }, "*");
    send();
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);
  return null;
}

const CTA_URL =
  "https://www.findbettertrades.com/vote-now-bdt" +
  "?aff=7101e814b48f2f39d846f83a1847d6c2ddf76e9d3306df9fcb61be9fab4b912c" +
  "&utm_source=fbt_blog&utm_medium=embed&utm_campaign=sector_radar";

const qc = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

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

          {/* Spacer */}
          <div className="h-4" />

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
