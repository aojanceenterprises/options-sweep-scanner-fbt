import { Link, useLocation } from "wouter";
import { Activity, LayoutDashboard, List, Target, RefreshCw } from "lucide-react";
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
    { href: "/signals", label: "Signals", icon: Target },
  ];

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-sidebar border-r border-sidebar-border flex flex-col">
        <div className="p-6">
          <Link href="/" className="flex items-center gap-3 text-primary">
            <Activity className="w-8 h-8" />
            <span className="font-mono font-bold text-xl tracking-tighter">SNAPBACK</span>
          </Link>
        </div>
        
        <nav className="flex-1 px-4 space-y-2">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <span className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md font-mono text-sm cursor-pointer transition-colors",
                location === item.href || (item.href !== "/" && location.startsWith(item.href))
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

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto bg-background">
        <div className="p-8 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
