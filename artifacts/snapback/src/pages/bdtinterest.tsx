import { useMemo } from "react";
import {
  ArrowRight, Sparkles, TrendingUp, Bell, Brain, Radar as RadarIcon,
  ShieldCheck, Clock, Check, Zap, Target, Lock, BookOpen, Gauge,
  Crown, Layers, XCircle, Eye,
} from "lucide-react";
import bdtLogoWide from "@assets/big_dipper_trades_transparent_1781626261837.png";
import imgDashboard from "@assets/bdt_renders/dashboard.png";
import imgDipMeter from "@assets/bdt_renders/dipmeter.png";
import imgAlerts from "@assets/bdt_renders/alerts.png";
import imgAiSummary from "@assets/bdt_renders/ai.png";
import imgRadar from "@assets/bdt_renders/radar.png";
import imgPlaybook from "@assets/bdt_renders/playbook.png";
import imgBlitz from "@assets/bdt_renders/blitz.png";
import imgVip from "@assets/bdt_renders/vip.png";
import { StarfieldBg } from "@/components/starfield-bg";
import { MichaelWidget } from "@/components/michael-widget";

// ── Offer figures — kept in step with the webinar offer model ─────────────────
const OFFER = {
  trialDays: "30",
  annualRate: "$997",
  twoYearPrice: "$497",
  twoYearAnchor: "$1,994",
  stack: {
    dashboard: "$999",
    alerts: "$497",
    outlook: "$497",
    radar: "$497",
    playbook: "$1,491",
  },
  valueTotal: "$3,981",
} as const;

// ── Claim link — forwards any incoming utm/aff params for CF attribution ──────
function useClaimUrl(): string {
  return useMemo(() => {
    const base = "https://www.findbettertrades.com/big";
    if (typeof window === "undefined") return base;
    const incoming = new URLSearchParams(window.location.search);
    const out = new URLSearchParams();
    // Only forward known attribution params (utm_*, aff) — never arbitrary input.
    for (const [k, v] of incoming) {
      if (k.toLowerCase().startsWith("utm_") || k.toLowerCase() === "aff") out.set(k, v);
    }
    if ([...out.keys()].length === 0) {
      out.set("utm_campaign", "bigdipper");
      out.set("utm_source", "bdtinterest");
      out.set("utm_medium", "salespage");
    }
    const qs = out.toString();
    return qs ? `${base}?${qs}` : base;
  }, []);
}

function CTA({ href, label = "GET MY FREE 30-DAY ACCESS", className = "" }: { href: string; label?: string; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={
        "group inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-7 py-4 text-base font-black tracking-tight text-primary-foreground shadow-lg shadow-primary/30 transition hover:bg-primary/90 hover:shadow-primary/40 " +
        className
      }
    >
      {label}
      <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
    </a>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 font-mono text-[11px] uppercase tracking-[0.25em] text-primary/70">
      {children}
    </div>
  );
}

// Glow-backed product render
function Render({ src, alt, max = "max-w-sm", eager = false }: { src: string; alt: string; max?: string; eager?: boolean }) {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[62%] w-[72%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-[80px]" />
      <img
        src={src}
        alt={alt}
        className={"relative mx-auto w-full drop-shadow-2xl " + max}
        loading={eager ? "eager" : "lazy"}
      />
    </div>
  );
}

// Image + copy row
function Showcase({
  img, alt, imgMax, icon: Icon, eyebrow, title, flip, children,
}: {
  img: string; alt: string; imgMax?: string; icon?: React.ElementType;
  eyebrow?: string; title: string; flip?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="grid items-center gap-8 sm:grid-cols-2">
      <div className={flip ? "sm:order-2" : ""}>
        <Render src={img} alt={alt} max={imgMax} />
      </div>
      <div className={flip ? "sm:order-1" : ""}>
        {eyebrow && (
          <div className="flex items-center gap-2 font-mono text-sm font-bold text-primary">
            {Icon && <Icon className="h-4 w-4" />} {eyebrow}
          </div>
        )}
        <h3 className="mt-2 font-mono text-xl font-bold tracking-tight sm:text-2xl">{title}</h3>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-slate-300">{children}</div>
      </div>
    </div>
  );
}

export default function BdtInterest() {
  const claimUrl = useClaimUrl();

  const fascinations = [
    "Why the pullbacks that scare everyone else out are exactly the ones worth buying, once one simple thing confirms.",
    "The two-part trigger that separates a real bounce from a falling knife (so you stop catching knives).",
    "How to watch 45+ big-name stocks at once without staring at a single chart all day.",
    "The one signal, three ways to trade it, from a steady shares play to an aggressive Blitz options play.",
    "Why the system says \"no\" to more setups than it says \"yes\" to, and why that discipline is the whole edge.",
  ];

  const features = [
    { icon: Target, title: "Big Dipper Signals", body: "Every setup the strategy fires, with the entry, stop, and target laid out across 45+ hand-tuned tickers. The plan is on the screen before you risk a dollar." },
    { icon: Bell, title: "Fast-Action Alerts", body: "The moment a name hits the buy zone and confirms its bounce, you get pinged. Catch the dip as it happens, not after the rip." },
    { icon: Brain, title: "Big Dipper Summary", body: "A plain-English read on every ticker: what's setting up, why it moved, and what the strategy is watching for next." },
    { icon: RadarIcon, title: "Sector Radar", body: "See which whole sectors are diving and which are turning back up, so you're early to the rotation, not late." },
    { icon: Gauge, title: "The Dip Meter", body: "Our signature fuel gauge shows how oversold a name is, from NO DIP to DEEP DIP, so you always know where the fuel is." },
    { icon: BookOpen, title: "The 3-Trade Playbook", body: "The full method written out, step by step. New to this? You'll know exactly how to place a trade by the end of day one." },
  ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0a0f1e] text-foreground">
      <StarfieldBg />

      {/* Nav */}
      <header className="relative z-10 mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <img src={bdtLogoWide} alt="Big Dipper Trades" className="h-10 w-auto" />
        <a
          href={claimUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 font-mono text-xs font-bold tracking-tight text-primary transition hover:bg-primary/20"
        >
          FREE ACCESS
        </a>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl px-5 pb-24">

        {/* ── LEAD ─ Hero ──────────────────────────────────────────────── */}
        <section className="pt-10 pb-14 text-center sm:pt-16">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-primary/80">
            <Sparkles className="h-3.5 w-3.5" /> Free 30-day access · no card
          </div>
          <h1 className="font-mono text-4xl font-black leading-[0.95] tracking-tighter sm:text-6xl">
            TRADE THE DIP.
            <br />
            <span className="text-primary">RIDE THE RIP.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            The stocks you already know go on sale more often than you'd think. Big Dipper Trades tells
            you <span className="text-white font-semibold">exactly which ones, exactly when</span>: the dip
            to buy, the bounce to ride, and a defined plan for both.
          </p>
          <div className="mt-9 flex flex-col items-center gap-3">
            <CTA href={claimUrl} />
            <p className="font-mono text-xs text-slate-500">
              The entire dashboard, free for {OFFER.trialDays} days · no card to start
            </p>
          </div>

          {/* Product shot */}
          <div className="relative mt-12">
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-[90px]" />
            <img
              src={imgDashboard}
              alt="The Big Dipper Trades dashboard"
              className="relative mx-auto w-full max-w-2xl drop-shadow-2xl"
              loading="eager"
            />
          </div>

          {/* Trust chips */}
          <div className="mx-auto mt-10 grid max-w-xl grid-cols-3 gap-3">
            {[
              { big: "45+", small: "big-name tickers, scanned for you" },
              { big: "24mo", small: "of real history behind every setting" },
              { big: "100%", small: "free to start, nothing held back" },
            ].map((s) => (
              <div key={s.small} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                <div className="font-mono text-xl font-black text-primary sm:text-2xl">{s.big}</div>
                <div className="mt-1 text-[10px] leading-snug text-slate-400">{s.small}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── LEAD ─ The problem ───────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>Let's be honest</SectionLabel>
          <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            Most people buy high and panic-sell low.
          </h2>
          <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-slate-300">
            <p>
              You see a stock ripping, you jump in near the top, and then it pulls back and shakes you out.
              Meanwhile the smart money was <span className="text-white">buying the dip you were too scared to touch.</span>
            </p>
            <p>
              The problem was never you. It's that you never had a repeatable signal telling you
              <span className="text-white"> when a pullback is actually a gift</span> instead of the start of a
              bigger drop, and no way to watch 45 tickers at once for it.
            </p>
            <p className="text-white font-semibold">
              That's the entire job Big Dipper Trades does for you.
            </p>
          </div>
        </section>

        {/* ── LEAD ─ Fascinations ──────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>What you're about to get</SectionLabel>
          <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            Inside the free dashboard, you'll discover:
          </h2>
          <ul className="mt-6 space-y-3.5">
            {fascinations.map((f) => (
              <li key={f} className="flex items-start gap-3 text-[15px] leading-relaxed text-slate-200">
                <Sparkles className="mt-1 h-4 w-4 shrink-0 text-primary" /> {f}
              </li>
            ))}
          </ul>
        </section>

        {/* ── BODY ─ The method ────────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>How it works</SectionLabel>
          <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            Buy the dip, but only once it proves itself.
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-slate-300">
            The strategy waits for a stock to get genuinely beaten down, deep into the dip, then it
            waits for one more thing: proof the bounce has actually started. Only when both line up does it
            fire a setup. Here's the shape of it:
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { n: "01", t: "The Dip", d: "A name you know sells off into the buy zone. The Dip Meter reads DEEP DIP." },
              { n: "02", t: "The Confirmation", d: "It stops falling and reclaims the prior day's high. The bounce is real, not a falling knife." },
              { n: "03", t: "The Ride", d: "You're in with a defined entry, stop, and target. The plan does the thinking." },
            ].map((s) => (
              <div key={s.n} className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
                <div className="font-mono text-xs font-bold text-primary">{s.n}</div>
                <div className="mt-2 font-mono text-lg font-bold tracking-tight">{s.t}</div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{s.d}</p>
              </div>
            ))}
          </div>

          <div className="mt-12">
            <Showcase img={imgDipMeter} alt="The Dip Meter" imgMax="max-w-xs" icon={Gauge} eyebrow="One glance says it all" title="Meet the Dip Meter.">
              <p>
                Forget confusing indicators. The Dip Meter reads like a fuel gauge, from NO DIP all the way
                to <span className="text-primary font-semibold">DEEP DIP</span>. When a name sinks into the
                deep end and the trend turns back up, that's the fuel the strategy is built to catch.
              </p>
            </Showcase>
          </div>
        </section>

        {/* ── BODY ─ What's inside ─────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>What's inside</SectionLabel>
          <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            The whole dashboard runs for you.
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-slate-300">
            You don't build anything. You don't sit and stare. You open it, see what fired, and act. Here's
            everything that's working for you behind the scenes:
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {features.map((f) => (
              <div key={f.title} className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-mono text-base font-bold tracking-tight">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{f.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 space-y-14">
            <Showcase img={imgAlerts} alt="Fast-action dip alerts on your phone" imgMax="max-w-[240px]" icon={Bell} eyebrow="Pinged the second it fires" title="The alert comes to you.">
              <p>
                You don't have to sit and watch charts. When a name hits the buy zone and confirms its
                bounce, the alert lands right on your phone, so you catch the dip as it happens instead of
                finding out after the rip.
              </p>
            </Showcase>

            <Showcase img={imgAiSummary} alt="The Big Dipper Summary" imgMax="max-w-sm" icon={Brain} eyebrow="Plain-English read" title="Know why, not just what." flip>
              <p>
                The Big Dipper Summary gives you the market outlook, the trend, and the setup at a glance, in
                words anyone can follow. No jargon, no cryptic indicators, just what the strategy is seeing and what
                it's watching for next.
              </p>
            </Showcase>
          </div>
        </section>

        {/* ── BODY ─ Sector angle ──────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>The bigger edge</SectionLabel>
          <Showcase img={imgRadar} alt="The Sector Radar" imgMax="max-w-sm" icon={RadarIcon} eyebrow="Sector Radar" title="Catch the whole sector turning.">
            <p>
              The biggest moves don't happen one stock at a time. They happen when an entire sector craters
              on fear and then quietly starts to revive. The Sector Radar watches tech, energy, healthcare,
              financials and more, so you see the rotation building.
            </p>
            <p className="text-white font-semibold">
              You're early to the recovery, not the last one to hear about it.
            </p>
          </Showcase>
        </section>

        {/* ── BODY ─ One signal, three trades ──────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>Your call, every time</SectionLabel>
          <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            One signal. Three ways to play it.
          </h2>
          <p className="mt-5 text-[15px] leading-relaxed text-slate-300">
            Every Big Dipper setup comes with a plan for your style, not a one-size-fits-all bet. The
            3-Trade Playbook shows you how to take the exact same signal three different ways:
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { icon: ShieldCheck, t: "Conservative", d: "Buy the shares. Steady, straightforward, and the easiest way to start.", tone: "text-primary" },
              { icon: Layers, t: "Balanced", d: "A middle-ground position that leans in without going all-in.", tone: "text-emerald-300" },
              { icon: Zap, t: "Aggressive", d: "The Blitz options play for traders who want maximum firepower on a move.", tone: "text-amber-300" },
            ].map((s) => (
              <div key={s.t} className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
                <s.icon className={"h-5 w-5 " + s.tone} />
                <div className="mt-3 font-mono text-base font-bold tracking-tight">{s.t}</div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{s.d}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 space-y-14">
            <Showcase img={imgPlaybook} alt="The 3-Trade Playbook" imgMax="max-w-md" icon={BookOpen} eyebrow="The 3-Trade Playbook" title="The whole method, written down.">
              <p>
                Never traded a dip in your life? The Playbook walks you through it: how to read the signal,
                pick your trade, set your stop, and take your target. If you can follow a recipe, you can
                follow a Big Dipper setup.
              </p>
            </Showcase>

            <Showcase img={imgBlitz} alt="The Blitz options play" imgMax="max-w-[240px]" icon={Zap} eyebrow="Want more firepower?" title="The Blitz." flip>
              <p>
                For the traders who want to press an edge, the Blitz turns a confirmed bounce into an
                aggressive options play: fast entry, momentum, and a defined target.
              </p>
              <p className="text-xs text-slate-500">
                Options carry more risk than shares. Only trade what you're comfortable with, and every setup
                still comes with a defined plan.
              </p>
            </Showcase>
          </div>
        </section>

        {/* ── BODY ─ Discipline / honest proof ─────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>Why it works</SectionLabel>
          <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            It says "no" more than it says "yes."
          </h2>
          <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-slate-300">
            <p>
              Most alert services fire on everything and let you sort out the mess. Big Dipper Trades is the
              opposite. Every name on the watchlist has to <span className="text-white">earn its spot</span>.
              Each one is tuned and stress-tested against two years of real market history, and only the ones that clear
              a strict bar make the cut.
            </p>
            <p className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
              <span>
                If a stock grinds instead of snapping back, it gets cut, even the popular ones. That
                discipline is the difference between a signal you can trust and noise you have to babysit.
              </span>
            </p>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-4 text-center">
            {[
              { big: "70%+", small: "backtested win rate on every watchlist name" },
              { big: "2yr", small: "of real history behind every setting" },
              { big: "1.4+", small: "profit factor bar each ticker must clear" },
            ].map((s) => (
              <div key={s.small} className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
                <div className="font-mono text-2xl font-black text-primary sm:text-4xl">{s.big}</div>
                <div className="mt-2 text-[11px] leading-snug text-slate-400">{s.small}</div>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs leading-relaxed text-slate-500">
            Backtested results are based on historical data and are not a promise of future returns. Trading
            involves risk, and stops are built into every setup for exactly that reason.
          </p>
        </section>

        {/* ── OFFER ─ The offer ────────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <div className="rounded-2xl border border-primary/30 bg-gradient-to-b from-primary/[0.08] to-transparent p-6 sm:p-9">
            <SectionLabel>The offer</SectionLabel>
            <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
              Start with {OFFER.trialDays} days of the full dashboard, free.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-slate-300">
              Not a stripped-down demo. The <span className="text-white font-semibold">entire</span> dashboard,
              every signal, every alert, the Summary, the Sector Radar, and the Playbook, unlocked for a full{" "}
              {OFFER.trialDays} days so you can see it work on real trades before you decide anything.
            </p>

            <ul className="mt-6 space-y-3">
              {[
                "Full access to every Big Dipper signal and fast-action alert",
                "The Big Dipper Summary and Sector Radar on all 45+ tickers",
                "The complete 3-Trade Playbook, so you can start trading day one",
              ].map((x) => (
                <li key={x} className="flex items-start gap-3 text-[15px] text-slate-200">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" /> {x}
                </li>
              ))}
            </ul>

            <div className="mt-7 rounded-xl border border-white/10 bg-black/20 p-5">
              <div className="flex items-center gap-2 font-mono text-sm font-bold text-amber-300">
                <Clock className="h-4 w-4" /> One thing to know
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                On day 31 the dashboard locks. If you love it, and most people do, you keep it for a
                one-time <span className="text-white font-semibold">{OFFER.twoYearPrice}</span> that covers a{" "}
                <span className="text-white font-semibold">full 2 years</span> (the going rate is{" "}
                {OFFER.annualRate}/year, so {OFFER.twoYearAnchor} in total, and you save over half). It's a single
                payment. <span className="text-white">Not a subscription, no auto-renew, no surprise rebills.</span>
              </p>
            </div>

            <div className="mt-8 flex flex-col items-center gap-3 text-center">
              <CTA href={claimUrl} />
              <p className="font-mono text-xs text-slate-500">
                Free for {OFFER.trialDays} days · decide later · cancel anytime before it locks
              </p>
            </div>
          </div>
        </section>

        {/* ── OFFER ─ Value stack ──────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>What you're actually getting</SectionLabel>
          <h2 className="font-mono text-2xl font-bold tracking-tight sm:text-3xl">
            Add it up. Then pay nothing to start.
          </h2>
          <div className="mt-8 overflow-hidden rounded-xl border border-white/10">
            {[
              { l: "The Big Dipper Dashboard & Signals", v: OFFER.stack.dashboard },
              { l: "Fast-Action Alerts", v: OFFER.stack.alerts },
              { l: "Big Dipper Summary on every ticker", v: OFFER.stack.outlook },
              { l: "Sector Radar", v: OFFER.stack.radar },
              { l: "The 3-Trade Playbook & manual", v: OFFER.stack.playbook },
            ].map((row, i) => (
              <div
                key={row.l}
                className={"flex items-center justify-between px-5 py-3.5 text-sm " + (i % 2 ? "bg-white/[0.02]" : "")}
              >
                <span className="text-slate-300">{row.l}</span>
                <span className="font-mono font-bold text-slate-400 line-through">{row.v}</span>
              </div>
            ))}
            <div className="flex items-center justify-between bg-primary/10 px-5 py-4">
              <span className="font-mono text-sm font-bold tracking-tight text-white">TOTAL VALUE</span>
              <span className="font-mono text-lg font-black text-white line-through decoration-primary/60">{OFFER.valueTotal}</span>
            </div>
            <div className="flex items-center justify-between bg-primary px-5 py-4 text-primary-foreground">
              <span className="font-mono text-sm font-black tracking-tight">YOUR PRICE TODAY</span>
              <span className="font-mono text-xl font-black">FREE</span>
            </div>
          </div>
        </section>

        {/* ── OFFER ─ VIP hint ─────────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <Showcase img={imgVip} alt="Little Dipper VIP signals" imgMax="max-w-[240px]" icon={Crown} eyebrow="Down the road" title="And there's a level above this.">
            <p>
              Once you're in, there's a path to <span className="text-white font-semibold">Little Dipper VIP</span>,
              a smaller, faster set of signals, plus lifetime access for the traders who want to go all in.
            </p>
            <p className="flex items-center gap-2 text-xs text-slate-400">
              <Lock className="h-3.5 w-3.5 text-primary" /> That's a conversation for later. Right now, just
              get in free and see it work.
            </p>
          </Showcase>
        </section>

        {/* ── OFFER ─ FAQ ──────────────────────────────────────────────── */}
        <section className="border-t border-white/5 py-14">
          <SectionLabel>Straight answers</SectionLabel>
          <div className="mt-2 space-y-6">
            {[
              { q: "Do I need experience to use this?", a: "No. The setups are laid out for you with the exact entry, stop, and target, and the Playbook walks you through placing your first trade. If you can follow a recipe, you can follow a Big Dipper setup." },
              { q: "Is this really free?", a: `Yes. The full dashboard is free for ${OFFER.trialDays} days, nothing held back. After that it locks unless you keep it for a one-time ${OFFER.twoYearPrice} covering two full years. No auto-renew.` },
              { q: "How much time does it take?", a: "The scanning, charting, and alerting is done for you. You show up, check the setups that fired, and decide which to take. Minutes, not hours." },
              { q: "Do I have to trade options?", a: "Not at all. Every signal works as a simple shares trade. The Blitz options play is there if you want more firepower, but it's completely optional." },
              { q: "What if I don't like it?", a: "Then you never pay a cent. You have the full trial to decide, and it simply locks on its own if you do nothing. No pressure, no rebills." },
            ].map((f) => (
              <div key={f.q}>
                <h3 className="font-mono text-base font-bold tracking-tight text-white">{f.q}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── OFFER ─ Final CTA ────────────────────────────────────────── */}
        <section className="border-t border-white/5 pt-14 text-center">
          <div className="mx-auto mb-5 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Eye className="h-6 w-6" />
          </div>
          <h2 className="font-mono text-3xl font-black tracking-tighter sm:text-4xl">
            The next dip is coming.
          </h2>
          <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-slate-300">
            Be ready for it with a plan you can actually follow. Get the full dashboard free and watch the
            strategy work on real trades, starting today.
          </p>
          <div className="mt-8 flex flex-col items-center gap-3">
            <CTA href={claimUrl} />
            <p className="flex items-center gap-1.5 font-mono text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> {OFFER.trialDays}-day full access · no card to start
            </p>
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-20 border-t border-white/5 pt-8 text-center">
          <div className="flex items-center justify-center gap-2 font-mono text-sm font-bold tracking-tight text-slate-400">
            <TrendingUp className="h-4 w-4 text-primary" /> BIG DIPPER TRADES
          </div>
          <p className="mx-auto mt-4 max-w-lg text-[11px] leading-relaxed text-slate-600">
            Trading stocks and options involves substantial risk and is not suitable for every investor.
            Past and backtested performance is not indicative of future results. Nothing here is financial
            advice. Questions? support@findbettertrades.com
          </p>
        </footer>
      </main>

      <MichaelWidget />
    </div>
  );
}
