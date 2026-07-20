import * as React from "react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { DiscountOpportunity } from "@workspace/api-client-react";

interface OpportunityCardProps {
  opportunity: DiscountOpportunity;
  delay?: number;
}

export function OpportunityCard({ opportunity, delay = 0 }: OpportunityCardProps) {
  const getTierVariant = (tier: string) => {
    switch (tier) {
      case 'weekend': return 'weekend';
      case 'black-friday': return 'blackFriday';
      case 'black-friday-plus': return 'blackFridayPlus';
      default: return 'outline';
    }
  };

  const getTierLabel = (tier: string) => {
    switch (tier) {
      case 'weekend': return 'WEEKEND DEAL';
      case 'black-friday': return 'BLACK FRIDAY';
      case 'black-friday-plus': return 'BLACK FRIDAY PLUS';
      default: return tier.toUpperCase();
    }
  };

  return (
    <Link href={`/opportunities/${opportunity.id}`} className="block h-full group">
      <Card 
        className="h-full border-border hover:border-primary/50 transition-colors animate-in fade-in slide-in-from-bottom-4 duration-500 fill-mode-both cursor-pointer"
        style={{ animationDelay: `${delay}ms` }}
      >
        <div className="absolute top-0 left-0 w-1 h-full bg-border group-hover:bg-primary transition-colors" />
        <div className="p-5 flex flex-col h-full">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h3 className="text-2xl font-bold font-sans tracking-tight mb-1">
                {opportunity.symbol}
              </h3>
              <p className="text-xs text-muted-foreground font-mono truncate max-w-[150px]">
                {opportunity.companyName}
              </p>
            </div>
            <Badge variant={getTierVariant(opportunity.tier)} className="uppercase shrink-0">
              {getTierLabel(opportunity.tier)}
            </Badge>
          </div>

          <div className="mt-auto grid grid-cols-2 gap-y-4 gap-x-2">
            <div>
              <div className="text-[10px] text-muted-foreground font-mono mb-1 uppercase tracking-wider">Discount</div>
              <div className="text-xl font-mono font-bold text-primary">
                -{opportunity.discountPct.toFixed(1)}%
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-muted-foreground font-mono mb-1 uppercase tracking-wider">Current</div>
              <div className="text-xl font-mono">
                ${opportunity.currentPrice.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground font-mono mb-1 uppercase tracking-wider">Strike / Exp</div>
              <div className="text-xs font-mono">
                {opportunity.strike} {opportunity.optionType.toUpperCase().charAt(0)} / {new Date(opportunity.expiry).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-muted-foreground font-mono mb-1 uppercase tracking-wider">% OTM</div>
              <div className="text-xs font-mono text-muted-foreground">
                {opportunity.underlyingPrice > 0
                  ? `+${(((opportunity.strike - opportunity.underlyingPrice) / opportunity.underlyingPrice) * 100).toFixed(1)}%`
                  : "—"}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border flex justify-between items-center">
             <div className="text-[10px] font-mono text-muted-foreground">
               DTE: {opportunity.dte}
             </div>
             {(opportunity as any).triggerDate ? (
               <div className="text-[10px] font-mono text-right flex items-center gap-1">
                 <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] inline-block shrink-0" />
                 <span className="text-[#22c55e]">
                   Triggered {new Date((opportunity as any).triggerDate + "T00:00:00").toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                 </span>
               </div>
             ) : (
               <div className="text-[10px] font-mono text-muted-foreground text-right">
                 Peak {new Date(opportunity.peakDate + "T00:00:00").toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
               </div>
             )}
          </div>
        </div>
      </Card>
    </Link>
  );
}
