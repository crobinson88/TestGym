import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A progress ring. `value` is 0..1 (clamped); null draws just the track, for a
// figure with no target.
export function Ring({
  value,
  size = 56,
  stroke = 5,
  tone = "accent",
  children,
  className,
  label,
}: {
  value: number | null;
  size?: number;
  stroke?: number;
  tone?: "accent" | "success" | "warn";
  children?: ReactNode;
  className?: string;
  label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(1, value));
  const toneClass = tone === "success" ? "text-success" : tone === "warn" ? "text-warn" : "text-accent";
  return (
    <div
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-line" />
        {v > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - v)}
            className={cn("stroke-current transition-[stroke-dashoffset] duration-500", toneClass)}
          />
        )}
      </svg>
      {children && <span className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums">{children}</span>}
    </div>
  );
}
