import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center border px-2.5 py-0.5 text-xs font-mono tracking-wider transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow hover:bg-primary/80",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow hover:bg-destructive/80",
        outline: "text-foreground",
        // New tier system
        bounce:   "border-orange-500/50 bg-orange-500/15 text-orange-400 font-bold",
        swing:    "border-amber-500/40  bg-amber-500/10  text-amber-400",
        position: "border-blue-500/40   bg-blue-500/10   text-blue-400",
        // Legacy (kept for backward compat during transition)
        weekend: "border-amber-500/30 bg-amber-500/10 text-amber-400",
        blackFriday: "border-orange-500/30 bg-orange-500/10 text-orange-400",
        blackFridayPlus: "border-red-500/30 bg-red-500/10 text-red-400",
        shortDated: "border-purple-500/30 bg-purple-500/10 text-purple-400",
        yolo:      "border-red-500/50 bg-red-500/15 text-red-400 font-bold",
        spikedown: "border-red-400/60 bg-red-500/20 text-red-300 font-bold",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
