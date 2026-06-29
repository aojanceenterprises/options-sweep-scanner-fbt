import { HelpCircle, PlayCircle, Mail, MessageSquare, ExternalLink, type LucideIcon } from "lucide-react";
import { useIsVip, useAuth } from "@/lib/auth";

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
