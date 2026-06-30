import { HelpCircle, PlayCircle, Mail, MessageSquare, ExternalLink, Layers, ListChecks, type LucideIcon } from "lucide-react";
import { useIsVip, useAuth } from "@/lib/auth";
import { TierBadge } from "@/components/tier-badge";
import { cn } from "@/lib/utils";

type QuickLink = {
  label: string;
  desc: string;
  href: string;
  icon: LucideIcon;
  vip?: boolean;
};

const VIDEOS = [
  {
    id: "AXGezIsoYT0",
    title: "Big Dipper Dashboard Walkthrough",
    description:
      "A full walkthrough of the Big Dipper Dashboard — how to read the Dip meter, find your setups, and track your signals.",
  },
];

const QUICK_LINKS: QuickLink[] = [
  {
    label: "Support Email",
    desc: "Questions, issues, or account help",
    href: "mailto:support@findbettertrades.com",
    icon: Mail,
  },
  {
    label: "Telegram Community",
    desc: "Join the private signal channel",
    href: "https://t.me/bigdippertrades",
    icon: MessageSquare,
    vip: true,
  },
  {
    label: "Upgrade / Account",
    desc: "Manage your membership or upgrade to VIP",
    href: "http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=help-page&utm_medium=app",
    icon: ExternalLink,
  },
];

// Plain-English breakdown of the five signal tiers (highest → lowest). The win-rate
// thresholds mirror calculateTier() on the backend exactly.
const SIGNAL_TIERS: { tier: number; range: string; desc: string }[] = [
  {
    tier: 5,
    range: "85%+ win rate",
    desc: "The highest rank there is. These tickers have hit their target on 85% or more of their completed trades. The badge glows purple because a track record doesn't get stronger than this.",
  },
  {
    tier: 4,
    range: "75–84% win rate",
    desc: "A heavy hitter — wins roughly three out of every four completed trades.",
  },
  {
    tier: 3,
    range: "65–74% win rate",
    desc: "A proven, reliable setup that wins clearly more often than it loses.",
  },
  {
    tier: 2,
    range: "50–64% win rate",
    desc: "Wins about half of its trades or a little better — a real edge that's still building consistency.",
  },
  {
    tier: 1,
    range: "Under 50%, or fewer than 5 completed trades",
    desc: "Either still warming up (a ticker needs 5 finished trades before it can rank higher) or its recent win rate has dipped below half. It's a \"not enough proof yet\" flag, not a thumbs-down.",
  },
];

// Every label that appears on a signal card, grouped the way you read the card
// top to bottom. `color` styles the little reference pill.
type CardLabel = { token: string; color?: string; desc: string };
const CARD_LABELS: { group: string; items: CardLabel[] }[] = [
  {
    group: "THE TOP ROW",
    items: [
      {
        token: "BUY",
        color: "text-green-400 border-green-900/50 bg-green-950/40",
        desc: "The direction of the play. Big Dipper setups are always long — you're buying the bounce as a ticker climbs out of a deep dip. We never short.",
      },
      {
        token: "T1–T5 · TIER",
        color: "text-amber-400 border-amber-900/50 bg-amber-950/40",
        desc: "The ticker's quality rank (for example T4 · PRIME or T3 · LOCK), earned from its real win-rate track record. The full ladder is in the next section.",
      },
      {
        token: "SHARES",
        color: "text-foreground/80 border-border bg-muted/30",
        desc: "Marks the simple version of the trade: just buy the actual shares of the stock.",
      },
      {
        token: "~ CALL OPT",
        color: "text-amber-400 border-amber-900/40 bg-amber-950/30",
        desc: "Marks the call-option version of the same trade, for more leverage. The little ~ is a reminder that option prices are live market quotes (about 15 minutes delayed), not promises.",
      },
      {
        token: "9:30 AM · JUN 9",
        color: "text-foreground/70 border-border bg-muted/20",
        desc: "The date and time the signal fired, shown right under the ticker symbol.",
      },
    ],
  },
  {
    group: "THE PRICE ROW",
    items: [
      {
        token: "ENTRY PRICE",
        color: "text-foreground/80 border-border bg-muted/30",
        desc: "The stock's price the moment the signal fired. This is your reference cost on the shares play.",
      },
      {
        token: "CURRENT PRICE",
        color: "text-foreground/80 border-border bg-muted/30",
        desc: "The live stock price right now (about 15 minutes delayed).",
      },
      {
        token: "STOP LOSS",
        color: "text-red-400 border-red-900/50 bg-red-950/30",
        desc: "The protect-your-capital exit. If price breaks this level the trade is closed to keep the loss small and defined.",
      },
    ],
  },
  {
    group: "THE PROGRESS BAR",
    items: [
      {
        token: "% OF THE WAY TO TARGET",
        color: "text-cyan-300 border-cyan-900/50 bg-cyan-950/30",
        desc: "How far the stock has traveled from your entry toward its take-profit target. 0% is right at entry; 100% means the target has been reached.",
      },
    ],
  },
  {
    group: "THE CALL OPTION PLAY",
    items: [
      {
        token: "$180 CALL (07/17/2026)",
        color: "text-green-400/80 border-green-900/40 bg-green-950/20",
        desc: "The exact contract this signal maps to — the strike price ($180), that it's a CALL, and the expiration date (07/17/2026).",
      },
      {
        token: "OPTION ENTRY",
        color: "text-green-400/80 border-green-900/40 bg-green-950/20",
        desc: "What the contract was quoted at when the signal fired. Heads up: the quote is per share and one contract controls 100 shares, so a ~$4.44 quote means about $444 in real cash to buy one contract.",
      },
      {
        token: "OPTION NOW",
        color: "text-green-400/80 border-green-900/40 bg-green-950/20",
        desc: "The live quote on that same contract right now (about 15 minutes delayed).",
      },
      {
        token: "GAIN / LOSS",
        color: "text-green-400/80 border-green-900/40 bg-green-950/20",
        desc: "Your running profit or loss on the option compared to the entry quote.",
      },
      {
        token: "REMAINING TO TARGET",
        color: "text-green-400/80 border-green-900/40 bg-green-950/20",
        desc: "The extra gain still left on the option if the stock travels the rest of the way to its target from here.",
      },
      {
        token: "PRICE N/A",
        color: "text-muted-foreground border-border bg-muted/20",
        desc: "Shown only when we can't pull a real, live quote for that exact contract. We never invent a number — if it isn't real, it says N/A.",
      },
    ],
  },
];

export default function HelpResources() {
  const isVip = useIsVip();
  const { user } = useAuth();

  // Point standard (2-year) users to the VIP upgrade page, everyone else to the 2-year page.
  const upgradeHref = user?.tier === "standard"
    ? "http://www.findbettertrades.com/vipupgrade?utm_campaign=bigdipper&utm_source=help-page-vip&utm_medium=app"
    : "http://www.findbettertrades.com/bdtupgrade?utm_campaign=bigdipper&utm_source=help-page&utm_medium=app";

  const quickLinks = QUICK_LINKS
    .filter((link) => !link.vip || isVip)
    .map((link) => link.label === "Upgrade / Account" ? { ...link, href: upgradeHref } : link);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-1">
          B.D.T // SUPPORT
        </div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight flex items-center gap-2.5">
          <HelpCircle className="w-6 h-6 text-primary" />
          Help & Resources
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          Tutorials, support links, and everything you need to get the most out of Big Dipper Trades.
        </p>
      </div>

      {/* Quick links */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-3">QUICK LINKS</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {quickLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-3 p-4 bg-card border border-border rounded-xl hover:border-primary/40 hover:bg-card/80 transition-colors group"
            >
              <link.icon className="w-4 h-4 text-primary mt-0.5 shrink-0 group-hover:scale-110 transition-transform" />
              <div>
                <div className="font-mono font-bold text-sm text-foreground">{link.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{link.desc}</div>
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Anatomy of a signal */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-3 flex items-center gap-1.5">
          <ListChecks className="w-3 h-3 text-primary" />
          ANATOMY OF A SIGNAL — WHAT EVERY LABEL MEANS
        </div>
        <p className="text-sm text-muted-foreground max-w-3xl mb-4">
          Each signal card is packed with shorthand. Here's exactly what every label means, read top to bottom — the badges across the top, the price row, the progress bar, and the call-option breakdown.
        </p>
        <div className="space-y-4 max-w-3xl">
          {CARD_LABELS.map((grp) => (
            <div key={grp.group} className="bg-card border border-border rounded-xl p-4 md:p-5">
              <div className="text-[10px] font-mono text-primary/80 tracking-widest mb-3">{grp.group}</div>
              <div className="space-y-3">
                {grp.items.map((it) => (
                  <div key={it.token} className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3">
                    <span className={cn(
                      "shrink-0 self-start inline-flex items-center font-mono text-[10px] font-bold tracking-wide uppercase border rounded px-1.5 py-0.5 whitespace-nowrap",
                      it.color ?? "text-foreground/80 border-border"
                    )}>
                      {it.token}
                    </span>
                    <span className="text-sm text-muted-foreground leading-relaxed">{it.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Signal tiers */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-3 flex items-center gap-1.5">
          <Layers className="w-3 h-3 text-primary" />
          SIGNAL TIERS — WHAT T1–T5 MEAN
        </div>
        <p className="text-sm text-muted-foreground max-w-3xl mb-4">
          Every ticker earns its own tier from its <strong className="text-foreground">real track record</strong> — its win rate across completed Big Dipper trades (wins divided by finished trades). Nothing is hand-picked. A ticker has to finish at least <strong className="text-foreground">5 trades</strong> before it can rank above Coiled, so newer names sit at T1 until they've proven themselves. Tiers move up and down on their own as results come in.
        </p>
        <div className="space-y-3 max-w-3xl">
          {SIGNAL_TIERS.map((t) => (
            <div key={t.tier} className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-4 bg-card border border-border rounded-xl p-4">
              <div className="shrink-0">
                <TierBadge tier={t.tier} />
              </div>
              <div>
                <div className="font-mono text-xs font-bold text-foreground tracking-wide mb-0.5">{t.range}</div>
                <div className="text-sm text-muted-foreground leading-relaxed">{t.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground/70 max-w-3xl mt-3 italic">
          A higher tier means a stronger history — it is never a guarantee of the next trade. Past results don't promise future ones.
        </p>
      </div>

      {/* Videos */}
      <div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-widest mb-3">VIDEO TUTORIALS</div>
        <div className="max-w-3xl space-y-6">
          {VIDEOS.map((v) => (
            <div
              key={v.id}
              className="bg-card border border-border rounded-xl overflow-hidden shadow-lg shadow-black/20"
            >
              <div className="aspect-video w-full bg-black">
                <iframe
                  className="w-full h-full"
                  src={`https://www.youtube.com/embed/${v.id}`}
                  title={v.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
              <div className="p-4 md:p-5">
                <h2 className="font-bold tracking-tight flex items-center gap-2 text-base md:text-lg">
                  <PlayCircle className="w-5 h-5 text-primary shrink-0" />
                  {v.title}
                </h2>
                <p className="text-sm text-muted-foreground mt-1.5">{v.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
