import { Link, useLocation } from "wouter";
import { Activity, LayoutDashboard, List, Target, RefreshCw, FlaskConical } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTriggerScan, useGetDashboardSummary } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { cn, formatDate } from "@/lib/utils";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const queryClient = useQueryClient();
  const scan = useTriggerScan();
  const { data: summary } = useGetDashboardSummary();

  const handleScan = () => {
    scan.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries();
      }
    });
  };

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/tickers", label: "Watchlist", icon: List },
    { href: "/signals", label: "BDT Setups", icon: Target },
    { href: "/lab", label: "Lab", icon: FlaskConical },
  ];

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  return (
    <div className="flex h-screen text-foreground overflow-hidden">

      {/* ── Desktop sidebar (hidden on mobile) ── */}
      <aside className="hidden md:flex w-64 bg-sidebar border-r border-sidebar-border flex-col shrink-0">
        <div className="p-6">
          <Link href="/" className="flex items-center gap-3 text-primary">
            <Activity className="w-8 h-8" />
            <span className="font-mono font-bold text-xl tracking-tighter">B.D.T</span>
          </Link>
        </div>

        <nav className="flex-1 px-4 space-y-2">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <span className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md font-mono text-sm cursor-pointer transition-colors",
                isActive(item.href)
                  ? "bg-primary/10 text-primary"
                  : "text-sidebar-foreground hover:bg-sidebar-accent"
              )}>
                <item.icon className="w-4 h-4" />
                {item.label}
              </span>
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-sidebar-border space-y-4">
          <div className="text-xs font-mono text-muted-foreground flex flex-col gap-1">
            <span>SYS.STATUS: <span className="text-green-500">ONLINE</span></span>
            <span>LAST_SCAN: {summary ? formatDate(summary.lastScanned) : "WAIT"}</span>
          </div>
          <Button
            onClick={handleScan}
            disabled={scan.isPending}
            className="w-full font-mono bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-0 focus-visible:outline-none"
          >
            <RefreshCw className={cn("w-4 h-4 mr-2", scan.isPending && "animate-spin")} />
            FORCE SCAN
          </Button>
        </div>
      </aside>

      {/* ── Mobile + Main content wrapper ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* ── Mobile top header (hidden on desktop) ── */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-sidebar border-b border-sidebar-border shrink-0">
          <Link href="/" className="flex items-center gap-2 text-primary">
            <Activity className="w-6 h-6" />
            <span className="font-mono font-bold text-lg tracking-tighter">B.D.T</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-muted-foreground hidden sm:block">
              {summary ? formatDate(summary.lastScanned) : ""}
            </span>
            <Button
              size="sm"
              onClick={handleScan}
              disabled={scan.isPending}
              className="font-mono text-xs bg-primary text-primary-foreground hover:bg-primary/90 h-8 px-3"
            >
              <RefreshCw className={cn("w-3 h-3 mr-1.5", scan.isPending && "animate-spin")} />
              SCAN
            </Button>
          </div>
        </header>

        {/* ── Page content ── */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-4 md:p-8 max-w-7xl mx-auto pb-24 md:pb-8">
            {children}
          </div>
        </main>

        {/* ── Mobile bottom nav (hidden on desktop) ── */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 flex bg-sidebar border-t border-sidebar-border">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href} className="flex-1">
              <span className={cn(
                "flex flex-col items-center justify-center gap-1 py-3 text-xs font-mono cursor-pointer transition-colors",
                isActive(item.href)
                  ? "text-primary"
                  : "text-muted-foreground"
              )}>
                <item.icon className="w-5 h-5" />
                {item.label === "BDT Setups" ? "Setups" : item.label}
              </span>
            </Link>
          ))}
        </nav>

      </div>
    </div>
  );
}
