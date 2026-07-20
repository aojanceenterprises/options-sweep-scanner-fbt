import * as React from "react";
import { useState } from "react";
import { useListDiscountOpportunities, getListDiscountOpportunitiesQueryKey, useTriggerDiscountScan } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { OpportunityCard } from "@/components/opportunity-card";
import { Loader2, Search, Filter, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Opportunities() {
  const [symbolSearch, setSymbolSearch] = useState("");
  const [activeTier, setActiveTier] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const queryParams = {
    ...(symbolSearch ? { symbol: symbolSearch.toUpperCase() } : {}),
    ...(activeTier ? { tier: activeTier as any } : {})
  };

  const { data: opportunities, isLoading } = useListDiscountOpportunities(queryParams, {
    query: {
      queryKey: getListDiscountOpportunitiesQueryKey(queryParams)
    }
  });

  const scanMutation = useTriggerDiscountScan({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListDiscountOpportunitiesQueryKey() });
      }
    }
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border">
        <div>
          <h1 className="text-3xl font-bold font-sans tracking-tight mb-2">
            All Opportunities
          </h1>
          <p className="text-muted-foreground font-mono text-sm">
            Filter and discover deeply discounted options contracts.
          </p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-4 mb-8">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input 
            placeholder="FILTER BY SYMBOL..." 
            className="pl-9 bg-secondary/50 border-border"
            value={symbolSearch}
            onChange={(e) => setSymbolSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0">
          <Filter className="w-4 h-4 text-muted-foreground mr-2 shrink-0" />
          <button 
            onClick={() => setActiveTier(null)}
            className={`px-3 py-1.5 border text-xs font-mono whitespace-nowrap transition-colors ${!activeTier ? 'bg-primary text-primary-foreground border-primary' : 'bg-transparent text-muted-foreground border-border hover:border-primary/50'}`}
          >
            ALL
          </button>
          <button 
            onClick={() => setActiveTier("weekend")}
            className={`px-3 py-1.5 border text-xs font-mono whitespace-nowrap transition-colors ${activeTier === 'weekend' ? 'bg-weekend text-weekend-foreground border-weekend' : 'bg-transparent text-weekend border-weekend/30 hover:border-weekend'}`}
          >
            WEEKEND (40%+)
          </button>
          <button 
            onClick={() => setActiveTier("black-friday")}
            className={`px-3 py-1.5 border text-xs font-mono whitespace-nowrap transition-colors ${activeTier === 'black-friday' ? 'bg-black-friday text-black-friday-foreground border-black-friday' : 'bg-transparent text-black-friday border-black-friday/30 hover:border-black-friday'}`}
          >
            BLACK FRIDAY (60%+)
          </button>
          <button 
            onClick={() => setActiveTier("black-friday-plus")}
            className={`px-3 py-1.5 border text-xs font-mono whitespace-nowrap transition-colors ${activeTier === 'black-friday-plus' ? 'bg-black-friday-plus text-black-friday-plus-foreground border-black-friday-plus' : 'bg-transparent text-black-friday-plus border-black-friday-plus/30 hover:border-black-friday-plus'}`}
          >
            BF PLUS (75%+)
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : opportunities && opportunities.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {opportunities.map((opp, i) => (
            <OpportunityCard key={opp.id} opportunity={opp} delay={Math.min(i * 50, 500)} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border p-12">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Search className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-sans font-bold mb-2">No results found</h3>
          <p className="text-muted-foreground font-mono text-sm max-w-md mb-6">
            {symbolSearch || activeTier ? "Try adjusting your filters to see more opportunities." : "No deals found in the latest scan."}
          </p>
          {!symbolSearch && !activeTier && (
            <Button onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending}>
              {scanMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
              RUN MARKET SCAN
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
