import { cn } from "@/lib/utils"

export interface TierBadgeProps {
  tier: number
  tierName?: string
  className?: string
}

const TIER_STYLES: Record<number, string> = {
  1: "bg-zinc-800 text-zinc-400 border border-zinc-700",
  2: "bg-blue-950/50 text-blue-400 border border-blue-900/50",
  3: "bg-green-950/50 text-green-400 border border-green-900/50",
  4: "bg-amber-950/50 text-amber-400 border border-amber-900/50",
  5: "bg-purple-950/50 text-purple-400 border border-purple-500/50 shadow-[0_0_10px_rgba(168,85,247,0.4)] animate-pulse",
}

const TIER_NAMES: Record<number, string> = {
  1: "Coiled",
  2: "Snap",
  3: "Lock",
  4: "Elite",
  5: "Apex",
}

export function TierBadge({ tier, tierName, className }: TierBadgeProps) {
  const style = TIER_STYLES[tier] ?? TIER_STYLES[1]
  const name = tierName ?? TIER_NAMES[tier] ?? "Unknown"

  return (
    <span className={cn(
      "px-2 py-0.5 rounded-sm text-xs font-mono font-medium tracking-wide uppercase",
      style,
      className
    )}>
      T{tier} {name}
    </span>
  )
}
