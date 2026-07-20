import * as React from "react";
import { useGetDiscountDashboard, getGetDiscountDashboardQueryKey, useTriggerScan } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { OpportunityCard } from "@/components/opportunity-card";
import { Loader2, Zap, ArrowRight, TrendingDown, Search } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";

// We'll use useTriggerDiscountScan if it exists, otherwise fallback to triggerScan or generic mutation
import { useTriggerDiscountScan, getListDiscountOpportunitiesQueryKey } from "@workspace/api-client-react";

export default function Dashboard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: dashboard, isLoading } = useGetDiscountDashboard({
    query: {
      queryKey: getGetDiscountDashboardQueryKey(),
      refetchInterval: 30_000,      // poll every 30s so results appear after scan
      refetchOnWindowFocus: true,
    }
  });

  const scanMutation = useTriggerDiscountScan({
    mutation: {
      onSuccess: () => {
        toast({
          title: "Scan Complete",
          description: "New opportunities have been found.",
        });
        queryClient.invalidateQueries({ queryKey: getGetDiscountDashboardQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListDiscountOpportunitiesQueryKey() });
      },
      onError: (err) => {
        toast({
          title: "Scan Failed",
          description: "Could not complete the market scan.",
          variant: "destructive"
        });
      }
    }
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="font-mono text-sm tracking-widest animate-pulse">ANALYZING OPTIONS CHAIN...</p>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return null;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-border">
        <div>
          <h1 className="text-4xl md:text-5xl font-bold font-sans tracking-tight mb-2 text-foreground">
            Deal Hunter's War Room
          </h1>
          <p className="text-muted-foreground font-mono">
            Tracking options down 40%+ from their 90-day peak.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="text-xs font-mono text-muted-foreground">
            LAST SCANNED: {dashboard.lastScanned ? new Date(dashboard.lastScanned).toLocaleTimeString() : 'NEVER'}
          </div>
          <Button 
            onClick={() => scanMutation.mutate()} 
            disabled={scanMutation.isPending}
            className="w-full md:w-auto font-mono text-sm tracking-widest px-6"
            size="lg"
          >
            {scanMutation.isPending ? (
              <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> SCANNING...</>
            ) : (
              <><Zap className="w-4 h-4 mr-2" /> SCAN NOW</>
            )}
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-secondary/30 border-border">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-muted-foreground mb-2">TOTAL OPPORTUNITIES</div>
            <div className="text-4xl font-sans font-bold">{dashboard.totalOpportunities}</div>
          </CardContent>
        </Card>
        <Card className="bg-weekend/5 border-weekend/20">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-weekend mb-2">WEEKEND DEAL (40%+)</div>
            <div className="text-4xl font-sans font-bold text-weekend">{dashboard.byTier.weekend}</div>
          </CardContent>
        </Card>
        <Card className="bg-black-friday/5 border-black-friday/20">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-black-friday mb-2">BLACK FRIDAY (60%+)</div>
            <div className="text-4xl font-sans font-bold text-black-friday">{dashboard.byTier.blackFriday}</div>
          </CardContent>
        </Card>
        <Card className="bg-black-friday-plus/5 border-black-friday-plus/20">
          <CardContent className="p-6">
            <div className="text-xs font-mono text-black-friday-plus mb-2">BF PLUS (75%+)</div>
            <div className="text-4xl font-sans font-bold text-black-friday-plus">{dashboard.byTier.blackFridayPlus}</div>
          </CardContent>
        </Card>
      </div>

      {/* Top Deals */}
      <div>
        <div className="flex items-center justify-between mb-6 mt-12">
          <h2 className="text-2xl font-bold font-sans flex items-center gap-3">
            <TrendingDown className="w-6 h-6 text-primary" />
            Top Discounted Assets
          </h2>
          <Link href="/opportunities">
            <Button variant="ghost" className="font-mono text-xs">
              VIEW ALL <ArrowRight className="w-3 h-3 ml-2" />
            </Button>
          </Link>
        </div>

        {dashboard.topDeals.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {dashboard.topDeals.map((deal, i) => (
              <OpportunityCard key={deal.id} opportunity={deal} delay={i * 100} />
            ))}
          </div>
        ) : (
          <Card className="border-dashed border-2 bg-transparent p-12 text-center">
            <CardContent>
              <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                <Search className="w-6 h-6 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-sans font-bold mb-2">No Active Deals</h3>
              <p className="text-muted-foreground font-mono text-sm max-w-md mx-auto mb-6">
                There are currently no options matching the 40%+ discount criteria.
              </p>
              <Button onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending}>
                RUN MARKET SCAN
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
