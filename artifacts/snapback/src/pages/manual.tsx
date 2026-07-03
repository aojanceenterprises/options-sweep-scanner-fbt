import {
  BookOpen,
  Gauge,
  Target,
  Layers,
  Zap,
  Bell,
  ShieldCheck,
  TrendingUp,
  Flame,
  Star,
  HelpCircle,
  CheckCircle2,
  Download,
  type LucideIcon,
} from "lucide-react";
import { TierBadge } from "@/components/tier-badge";
import { cn } from "@/lib/utils";

type Section = { id: string; label: string; icon: LucideIcon };

const SECTIONS: Section[] = [
  { id: "overview", label: "What Is Big Dipper", icon: BookOpen },
  { id: "dip-meter", label: "The Dip Meter", icon: Gauge },
  { id: "signal-card", label: "Reading a Signal Card", icon: Target },
  { id: "three-ways", label: "Three Ways To Trade", icon: Layers },
  { id: "tiers", label: "Signal Tiers", icon: Zap },
  { id: "alerts", label: "Alerts & Notifications", icon: Bell },
  { id: "little-dipper", label: "Little Dipper (VIP)", icon: Star },
  { id: "rules", label: "Rules We Never Break", icon: ShieldCheck },
  { id: "faq", label: "FAQ", icon: HelpCircle },
];

const SIGNAL_TIERS: { tier: number; range: string; desc: string }[] = [
  { tier: 5, range: "85%+ win rate", desc: "The highest rank there is. These tickers have hit their target on 85% or more of their completed trades." },
  { tier: 4, range: "75–84% win rate", desc: "A heavy hitter — wins roughly three out of every four completed trades." },
  { tier: 3, range: "65–74% win rate", desc: "A proven, reliable setup that wins clearly more often than it loses." },
  { tier: 2, range: "50–64% win rate", desc: "Wins about half of its trades or a little better — a real edge that's still building consistency." },
  { tier: 1, range: "Under 50%, or fewer than 5 completed trades", desc: "Either still warming up (needs 5 finished trades to rank higher) or its recent win rate dipped below half." },
];

const RULES: { title: string; desc: string }[] = [
  {
    title: "We never show a made-up option price.",
    desc: "Every option quote you see is a real, live market price. If we can't get a real quote, the card says \"N/A\" — never a guess.",
  },
  {
    title: "We never short.",
    desc: "Big Dipper setups are always long — buying the bounce as a ticker climbs out of a deep dip.",
  },
  {
    title: "One trade at a time, per ticker.",
    desc: "A ticker won't fire a new signal while it already has an active one open — no doubling up.",
  },
  {
    title: "Tiers are earned, not assigned.",
    desc: "A ticker's T1–T5 badge comes purely from its real, completed win-loss record. Nothing is hand-picked, and a ticker needs at least 5 finished trades before it can rank above Coiled.",
  },
  {
    title: "Setup alerts fire once, same-day.",
    desc: "You're only pinged for a setup that triggered today — not old carryovers being re-announced as new.",
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "What does \"RSI\" or \"the Dip\" actually measure?",
    a: "It's a read on how oversold a ticker is — how deep it's dipped before a bounce. We show it as a simple fuel-gauge (NO DIP → DEEP DIP) instead of a raw number, because the zone is what matters, not the exact figure.",
  },
  {
    q: "Why does an option sometimes say \"N/A\"?",
    a: "That means we couldn't pull a real, live quote for that exact contract at that moment. We will never substitute an estimated or calculated price — it's real or it's N/A.",
  },
  {
    q: "What's the difference between the Shares, Option, and Blitz plays?",
    a: "All three come from the exact same signal. Shares is the lowest-risk, buy-the-stock version. Option adds leverage with an in-the-money call. Blitz is a short-dated, high-leverage call for the fastest, highest-risk version of the same trade. See the Playbook page for a full real-trade breakdown.",
  },
  {
    q: "What is the Little Dipper?",
    a: "It's our VIP-only signal tier — the highest-conviction setups, flagged for members with VIP / Lifetime access. Everyone else sees the standard Big Dipper signal set.",
  },
  {
    q: "Where do I get alerted when a new setup fires?",
    a: "In-app on the Alerts page, plus Telegram if you're in the private channel (VIP). We only ping for the entry — trade closes (win or loss) are tracked in the app but not pushed as a notification, to avoid alert fatigue.",
  },
  {
    q: "How often does the dashboard scan for new setups?",
    a: "Every 30 minutes during market hours, automatically. You'll see the countdown to the next scan in the sidebar.",
  },
];

function SectionHeading({ icon: Icon, children, id }: { icon: LucideIcon; children: React.ReactNode; id: string }) {
  return (
    <div id={id} className="scroll-mt-24 flex items-center gap-2.5 mb-3">
      <Icon className="w-5 h-5 text-primary shrink-0" />
      <h2 className="text-xl md:text-2xl font-black tracking-tight">{children}</h2>
    </div>
  );
}

export default function Manual() {
  return (
    <div id="manual-print-content" className="space-y-10 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-1">
            B.D.T // MEMBER MANUAL
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-primary" />
            Big Dipper Manual
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5 max-w-2xl">
            Everything a member needs to know, in one place — how the strategy works, how to read a signal, and how to trade it.
            Bookmark this page and send it to anyone new to the dashboard.
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="no-print shrink-0 flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg font-mono font-bold text-xs tracking-widest hover:opacity-90 transition-opacity"
        >
          <Download className="w-3.5 h-3.5" />
          DOWNLOAD PDF
        </button>
      </div>

      {/* Table of contents */}
      <div className="bg-card border border-border rounded-xl p-4 md:p-5">
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-3">TABLE OF CONTENTS</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="flex items-center gap-2 px-3 py-2 rounded-md text-xs font-mono text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors"
            >
              <s.icon className="w-3.5 h-3.5 shrink-0" />
              <span>{s.label}</span>
            </a>
          ))}
        </div>
      </div>

      {/* Overview */}
      <section>
        <SectionHeading icon={BookOpen} id="overview">What Is Big Dipper</SectionHeading>
        <div className="space-y-3 text-sm text-muted-foreground leading-relaxed max-w-3xl">
          <p>
            Big Dipper is a trading signal system that watches a list of 45+ stocks and ETFs every 30 minutes during market hours,
            looking for one specific pattern: a stock that has dipped deeply oversold and is now snapping back — closing above its
            previous bar's high right as momentum turns.
          </p>
          <p>
            When that pattern confirms, the dashboard fires a signal automatically. It's not predicted or forecast — it's detected,
            in real time, off live market data. From there, everything is tracked for you: entry price, stop-loss, take-profit, and
            (where available) a matching real option contract.
          </p>
          <p>
            Every ticker earns its own rank (T1–T5) purely from its actual completed win-loss record, so you always know which
            names have the strongest proven history.
          </p>
        </div>
      </section>

      {/* Dip meter */}
      <section>
        <SectionHeading icon={Gauge} id="dip-meter">The Dip Meter</SectionHeading>
        <div className="space-y-3 text-sm text-muted-foreground leading-relaxed max-w-3xl">
          <p>
            Instead of showing a raw technical number, every ticker has a simple fuel-gauge style meter called <strong className="text-foreground">the Dip</strong>.
            It answers one question: how deep has this ticker dipped before its bounce?
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 my-4">
            {[
              { label: "NO DIP", color: "text-muted-foreground bg-muted-foreground/10 border-border" },
              { label: "EASING", color: "text-yellow-400 bg-yellow-400/10 border-yellow-900/40" },
              { label: "DIPPING", color: "text-amber-400 bg-amber-400/10 border-amber-900/40" },
              { label: "DIP ZONE", color: "text-green-400 bg-green-400/10 border-green-900/40" },
              { label: "DEEP DIP", color: "text-cyan-400 bg-cyan-400/10 border-cyan-900/40" },
            ].map((z) => (
              <div key={z.label} className={cn("rounded-lg border px-2.5 py-2 text-center font-mono text-[10px] font-bold tracking-wide", z.color)}>
                {z.label}
              </div>
            ))}
          </div>
          <p>
            A deeper dip means a fuller tank — and a more prime Snapback setup. The gauge fills left to right as a ticker moves from
            "no dip" toward "deep dip." You'll see this meter on the Watchlist, the Dashboard, and every ticker's detail page.
          </p>
        </div>
      </section>

      {/* Signal card anatomy */}
      <section>
        <SectionHeading icon={Target} id="signal-card">Reading a Signal Card</SectionHeading>
        <div className="space-y-4 text-sm text-muted-foreground leading-relaxed max-w-3xl">
          <p>Every signal card is dense with information. Here's what each part means, top to bottom.</p>
          <div className="space-y-3">
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-[10px] font-mono text-primary/80 tracking-widest mb-2">TOP ROW</div>
              <p>
                <span className="font-mono text-green-400 font-bold">BUY</span> marks the direction (always long) ·
                the <span className="font-mono text-amber-400 font-bold">T1–T5 tier badge</span> shows the ticker's earned rank ·
                the fired timestamp shows exactly when the setup triggered.
              </p>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-[10px] font-mono text-primary/80 tracking-widest mb-2">PRICE ROW</div>
              <p>
                <span className="font-mono font-bold text-foreground">Entry Price</span> is the stock's price the moment the signal fired ·
                <span className="font-mono font-bold text-foreground"> Current Price</span> is the live price now ·
                <span className="font-mono font-bold text-red-400"> Stop Loss</span> is the level that closes the trade to protect capital.
              </p>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-[10px] font-mono text-primary/80 tracking-widest mb-2">PROGRESS BAR</div>
              <p>Shows how far the price has traveled from entry toward the take-profit target — 0% is entry, 100% is target hit.</p>
            </div>
            <div className="bg-card border border-border rounded-xl p-4">
              <div className="text-[10px] font-mono text-primary/80 tracking-widest mb-2">OPTION ROW</div>
              <p>
                Shows the exact matching call contract (strike + expiration), its entry quote, its live quote now, and your running
                gain/loss. If a real quote isn't available, it always reads <span className="font-mono">N/A</span> — never a guess.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Three ways to trade */}
      <section>
        <SectionHeading icon={Layers} id="three-ways">Three Ways To Trade The Same Signal</SectionHeading>
        <p className="text-sm text-muted-foreground max-w-3xl mb-4">
          Every signal can be traded three different ways, depending on your risk tolerance. All three come from the exact same
          alert — you just choose how much leverage and risk you want. See the <span className="text-primary">Playbook</span> page
          for a full real-trade walkthrough of all three side by side.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-card border border-primary/30 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span className="font-mono text-[10px] tracking-widest text-primary font-bold">CONSERVATIVE</span>
            </div>
            <div className="font-bold text-sm mb-1.5">The Shares</div>
            <p className="text-xs text-muted-foreground leading-relaxed">Buy the actual stock at the flagged entry. Lowest risk, capped at the stop-loss, no time decay.</p>
          </div>
          <div className="bg-card border border-amber-500/30 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-amber-400" />
              <span className="font-mono text-[10px] tracking-widest text-amber-400 font-bold">BALANCED</span>
            </div>
            <div className="font-bold text-sm mb-1.5">BDT Option</div>
            <p className="text-xs text-muted-foreground leading-relaxed">An in-the-money call on the same signal. Real leverage, risk defined to the premium paid.</p>
          </div>
          <div className="bg-card border border-violet-500/30 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Flame className="w-4 h-4 text-violet-400" />
              <span className="font-mono text-[10px] tracking-widest text-violet-400 font-bold">AGGRESSIVE</span>
            </div>
            <div className="font-bold text-sm mb-1.5">BDT Blitz</div>
            <p className="text-xs text-muted-foreground leading-relaxed">A short-dated call for maximum pop on fast-moving setups. Highest risk, highest reward.</p>
          </div>
        </div>
      </section>

      {/* Tiers */}
      <section>
        <SectionHeading icon={Zap} id="tiers">Signal Tiers — What T1–T5 Mean</SectionHeading>
        <p className="text-sm text-muted-foreground max-w-3xl mb-4">
          Every ticker earns its own tier from its real track record — win rate across its own completed trades. A ticker needs at
          least 5 finished trades before it can rank above Coiled, so newer names start at T1 until they've proven themselves.
          Tiers move up and down on their own as results come in — nothing is hand-picked.
        </p>
        <div className="space-y-3 max-w-3xl">
          {SIGNAL_TIERS.map((t) => (
            <div key={t.tier} className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 bg-card border border-border rounded-xl p-4">
              <div className="shrink-0"><TierBadge tier={t.tier} /></div>
              <div>
                <div className="font-mono text-xs font-bold text-foreground tracking-wide mb-0.5">{t.range}</div>
                <div className="text-sm text-muted-foreground leading-relaxed">{t.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Alerts */}
      <section>
        <SectionHeading icon={Bell} id="alerts">Alerts & Notifications</SectionHeading>
        <div className="space-y-3 text-sm text-muted-foreground leading-relaxed max-w-3xl">
          <p>
            The <span className="text-primary">Alerts</span> page in the dashboard keeps a running feed of everything worth knowing:
            new setups as they fire, take-profit wins as they land, and big single-day movers across the watchlist.
          </p>
          <p>
            VIP members also get pinged directly in the private Telegram channel the moment a new setup fires. We intentionally
            only push the entry alert — trade closes (win or loss) are tracked in-app but not sent as a separate notification, so
            your phone doesn't light up all day.
          </p>
          <p>
            A setup only alerts on the day it actually triggers — you won't get a "just fired" ping for something that formed
            yesterday and is still open.
          </p>
        </div>
      </section>

      {/* Little Dipper / VIP */}
      <section>
        <SectionHeading icon={Star} id="little-dipper">Little Dipper (VIP)</SectionHeading>
        <div className="space-y-3 text-sm text-muted-foreground leading-relaxed max-w-3xl">
          <p>
            The <strong className="text-foreground">Little Dipper</strong> is our highest-conviction signal tier, reserved for VIP
            and Lifetime members. These are the same detection engine and the same rules — just the strongest setups, surfaced
            first, with priority Telegram alerts and access to the Lab backtesting tool.
          </p>
          <p>
            Standard members see the full Big Dipper signal set across the whole watchlist — the Little Dipper badge is simply an
            extra layer on top for VIP.
          </p>
        </div>
      </section>

      {/* Rules */}
      <section>
        <SectionHeading icon={ShieldCheck} id="rules">Rules We Never Break</SectionHeading>
        <div className="space-y-2.5 max-w-3xl">
          {RULES.map((r) => (
            <div key={r.title} className="flex items-start gap-3 bg-card border border-border rounded-xl p-4">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-sm text-foreground">{r.title}</div>
                <div className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{r.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section>
        <SectionHeading icon={HelpCircle} id="faq">Frequently Asked Questions</SectionHeading>
        <div className="space-y-3 max-w-3xl">
          {FAQ.map((f) => (
            <div key={f.q} className="bg-card border border-border rounded-xl p-4">
              <div className="font-bold text-sm text-foreground mb-1.5">{f.q}</div>
              <div className="text-sm text-muted-foreground leading-relaxed">{f.a}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer note */}
      <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 text-xs font-mono text-muted-foreground max-w-3xl">
        Still have a question this manual doesn't answer? Reach out any time at{" "}
        <a href="mailto:support@findbettertrades.com" className="text-primary font-bold hover:underline">support@findbettertrades.com</a>{" "}
        or check the <span className="text-primary">Help & Resources</span> page for video walkthroughs.
      </div>
    </div>
  );
}
