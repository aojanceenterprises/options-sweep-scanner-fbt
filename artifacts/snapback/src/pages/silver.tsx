import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";

const CTA_URL =
  "https://www.findbettertrades.com/vote-now-bdt" +
  "?aff=03d7bf6a2b385abacd3391b59dec3d221e14cc8cd3f4284bc929b317b1b6df1e%2F" +
  "&utm_campaign=bigdipper&utm_source=fbt-yt&utm_medium=sup";

const VIDEO_ID = "-LvmHBReV8I";

export default function SilverPage() {
  return (
    <div className="min-h-screen bg-[#080c18] text-white font-sans">

      {/* Nav */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/5">
        <img src={bdtLogoWide} alt="Big Dipper Trading" className="h-8" />
        <a
          href={CTA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-cyan-500 hover:bg-cyan-400 transition-colors text-[#080c18] font-bold text-sm px-4 py-2 rounded-lg"
        >
          Get Free Access
        </a>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-14">

        {/* Eyebrow */}
        <p className="text-center font-mono text-xs font-bold tracking-widest text-cyan-400 uppercase mb-4">
          Live Trade Breakdown
        </p>

        {/* Headline */}
        <h1 className="text-center text-4xl md:text-5xl font-extrabold leading-tight mb-4">
          Silver Just Triggered a<br />
          <span className="text-cyan-400">Big Dipper Snapback Setup</span>
        </h1>

        <p className="text-center text-lg text-white/55 mb-10 max-w-xl mx-auto leading-relaxed">
          Watch the full breakdown of the trade — entry, stop, and target — powered by the same scanner that runs 45+ tickers every 30 minutes.
        </p>

        {/* YouTube embed */}
        <div className="rounded-2xl overflow-hidden shadow-2xl shadow-cyan-500/10 border border-white/8 mb-10">
          <div className="relative w-full" style={{ paddingBottom: "56.25%" }}>
            <iframe
              src={`https://www.youtube.com/embed/${VIDEO_ID}?rel=0&modestbranding=1`}
              title="Silver Big Dipper Trade Breakdown"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 w-full h-full"
              style={{ border: "none" }}
            />
          </div>
        </div>

        {/* What they'll get */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-12">
          {[
            { icon: "🎯", title: "Exact Entry Price", body: "Not a guess — the real price the moment the setup fires." },
            { icon: "🛑", title: "Stop & Target Set", body: "Pre-calculated stop loss and take-profit on every signal." },
            { icon: "⚡", title: "45+ Tickers Scanned", body: "Stocks, ETFs, metals, energy — every 30 minutes, live." },
          ].map(({ icon, title, body }) => (
            <div
              key={title}
              className="rounded-xl border border-white/8 bg-white/[0.03] p-5"
            >
              <div className="text-3xl mb-3">{icon}</div>
              <div className="font-bold text-base text-white mb-1">{title}</div>
              <p className="text-sm leading-relaxed text-white/50">{body}</p>
            </div>
          ))}
        </div>

        {/* CTA card */}
        <div className="rounded-2xl bg-gradient-to-br from-cyan-950/60 to-[#0a0f1e] border border-cyan-500/20 p-10 text-center shadow-xl shadow-cyan-500/5">
          <p className="font-mono text-xs font-bold tracking-widest text-cyan-400 uppercase mb-4">
            Limited Free Access
          </p>
          <h2 className="text-3xl md:text-4xl font-extrabold mb-4 leading-tight">
            Get the signals behind<br />trades like this — free
          </h2>
          <p className="text-lg text-white/55 mb-8 max-w-md mx-auto leading-relaxed">
            The same scanner that found this Silver setup runs on 45+ tickers every 30 minutes. Free dashboard access. No credit card.
          </p>
          <a
            href={CTA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-cyan-500 hover:bg-cyan-400 transition-colors text-[#080c18] font-extrabold text-lg px-10 py-4 rounded-xl shadow-lg shadow-cyan-500/30"
          >
            Get Free Access Now
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
            </svg>
          </a>
          <p className="text-sm text-white/30 mt-4">No credit card required · Limited spots available</p>
        </div>

      </main>

      {/* Footer */}
      <footer className="text-center font-mono text-[10px] text-white/20 tracking-widest uppercase py-8 border-t border-white/5">
        © {new Date().getFullYear()} Big Dipper Trading · findbettertrades.com
      </footer>

    </div>
  );
}
