import { cn } from "@/lib/utils";

/**
 * THE DIP — a fuel-gauge / fear-greed style meter.
 *
 * Converts an internal momentum reading into a "how deep is the dip" fill.
 * NEVER shows a raw number — only a fill level + descriptive zone, the way a
 * fuel gauge or a fear-&-greed dial reads E → F. A deeper dip = a fuller tank
 * = a more prime Snapback setup.
 *
 * Mapping: a high reading (~70) = no dip (empty). A low reading (~22) = deep
 * dip (full). Everything in between scales linearly.
 */

const TOP = 70; // no dip
const BOTTOM = 22; // deep dip

export function rsiToDip(rsi: number): number {
  return Math.round(Math.min(100, Math.max(0, ((TOP - rsi) / (TOP - BOTTOM)) * 100)));
}

export interface DipZone {
  from: number;
  to: number;
  label: string;
  color: string; // tailwind text color
  bar: string; // tailwind bg color
  hex: string;
}

export const DIP_ZONES: DipZone[] = [
  { from: 0, to: 20, label: "NO DIP", color: "text-muted-foreground", bar: "bg-muted-foreground/40", hex: "#64748b" },
  { from: 20, to: 40, label: "EASING", color: "text-yellow-400", bar: "bg-yellow-400", hex: "#eab308" },
  { from: 40, to: 60, label: "DIPPING", color: "text-amber-400", bar: "bg-amber-400", hex: "#f59e0b" },
  { from: 60, to: 80, label: "DIP ZONE", color: "text-green-400", bar: "bg-green-400", hex: "#22c55e" },
  { from: 80, to: 101, label: "DEEP DIP", color: "text-cyan-400", bar: "bg-cyan-400", hex: "#06b6d4" },
];

export function dipZoneFor(dip: number): DipZone {
  return DIP_ZONES.find((z) => dip >= z.from && dip < z.to) ?? DIP_ZONES[DIP_ZONES.length - 1];
}

export function dipLabelForRsi(rsi: number): { label: string; color: string; dip: number } {
  const dip = rsiToDip(rsi);
  const z = dipZoneFor(dip);
  return { label: z.label, color: z.color, dip };
}

// ─── Compact inline meter (cards, tiles, table rows) ──────────────────────────

export function DipMeterCompact({
  rsi,
  showLabel = true,
  className,
}: {
  rsi: number;
  showLabel?: boolean;
  className?: string;
}) {
  const dip = rsiToDip(rsi);
  const zone = dipZoneFor(dip);
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {showLabel && (
        <span className={cn("font-mono text-xs font-bold tracking-wide leading-none", zone.color)}>
          {zone.label}
        </span>
      )}
      <div className="h-2 w-full rounded-full bg-muted/40 overflow-hidden relative">
        <div
          className={cn("h-full rounded-full transition-all", zone.bar)}
          style={{ width: `${Math.max(4, dip)}%` }}
        />
      </div>
    </div>
  );
}

// ─── Full fuel-gauge (ticker detail hero) ─────────────────────────────────────

export function DipMeter({
  rsi,
  className,
}: {
  rsi: number;
  className?: string;
}) {
  const dip = rsiToDip(rsi);
  const zone = dipZoneFor(dip);

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-end justify-between">
        <div>
          <div className="font-mono text-[10px] text-muted-foreground tracking-widest">THE DIP</div>
          <div className={cn("font-mono font-black text-2xl tracking-tight leading-none mt-1", zone.color)}>
            {zone.label}
          </div>
        </div>
        <div className="font-mono text-[10px] text-muted-foreground/60 tracking-widest text-right leading-tight">
          DEEPER DIP
          <br />= PRIME SETUP
        </div>
      </div>

      {/* Gradient fuel bar */}
      <div className="relative">
        <div className="h-3.5 w-full rounded-full overflow-hidden bg-gradient-to-r from-muted-foreground/30 via-yellow-500/30 to-cyan-500/30">
          <div
            className={cn("h-full rounded-full transition-all duration-700", zone.bar)}
            style={{ width: `${Math.max(4, dip)}%` }}
          />
        </div>
        {/* Zone divider ticks */}
        <div className="absolute inset-0 flex justify-between px-[20%] pointer-events-none">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-px h-full bg-background/40" />
          ))}
        </div>
      </div>

      {/* Edge labels */}
      <div className="flex justify-between font-mono text-[9px] text-muted-foreground/50 tracking-widest">
        <span>NO DIP</span>
        <span>DEEP DIP</span>
      </div>
    </div>
  );
}
