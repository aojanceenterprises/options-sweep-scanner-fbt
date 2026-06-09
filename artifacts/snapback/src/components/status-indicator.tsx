import { cn } from "@/lib/utils"

export interface StatusIndicatorProps {
  status: "active" | "watching" | "none" | string
  signalType?: "big" | "little" | null
  className?: string
}

export function StatusIndicator({ status, signalType, className }: StatusIndicatorProps) {
  let indicator = null

  const isBig    = status === "active" && signalType === "big"
  const isLittle = status === "active" && signalType === "little"
  const isActive = status === "active"

  const label =
    isBig    ? "BIG DIPPER" :
    isLittle ? "LITTLE DIPPER" :
    status === "watching" ? "WATCHING" :
    status === "active"  ? "ACTIVE" :
    status

  if (isActive) {
    indicator = (
      <span className="relative flex h-2.5 w-2.5">
        <span className={cn(
          "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
          isBig ? "bg-cyan-400" : isLittle ? "bg-violet-400" : "bg-green-400"
        )} />
        <span className={cn(
          "relative inline-flex rounded-full h-2.5 w-2.5",
          isBig ? "bg-cyan-500" : isLittle ? "bg-violet-500" : "bg-green-500"
        )} />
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
        isBig    ? "text-cyan-400 font-bold" :
        isLittle ? "text-violet-400 font-bold" :
        status === "watching" ? "text-yellow-500" :
        status === "active"   ? "text-green-500 font-bold" :
        "text-zinc-500"
      )}>
        {label}
      </span>
    </div>
  )
}
