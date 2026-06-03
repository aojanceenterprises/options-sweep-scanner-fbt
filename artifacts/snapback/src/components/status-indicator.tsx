import { cn } from "@/lib/utils"

export interface StatusIndicatorProps {
  status: "active" | "watching" | "none" | string
  className?: string
}

export function StatusIndicator({ status, className }: StatusIndicatorProps) {
  let indicator = null

  if (status === "active") {
    indicator = (
      <span className="relative flex h-2.5 w-2.5">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
      </span>
    )
  } else if (status === "watching") {
    indicator = <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-yellow-500"></span>
  } else {
    indicator = <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-zinc-700"></span>
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {indicator}
      <span className={cn(
        "text-xs font-mono tracking-widest uppercase",
        status === "active" ? "text-green-500 font-bold" :
        status === "watching" ? "text-yellow-500" : "text-zinc-500"
      )}>
        {status}
      </span>
    </div>
  )
}
