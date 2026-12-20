import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  count?: ReactNode;
  icon?: ReactNode;
}

export function Chip({ active = false, count, icon, className, children, type = "button", ...props }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition active:scale-[0.98]",
        active ? "border-accent bg-accent/10 text-accent" : "border-line text-text hover:bg-surface2",
        "disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {icon}
      {children}
      {count !== undefined && count !== null && (
        <span className={cn("text-xs font-semibold tabular-nums", active ? "text-accent" : "text-muted")}>{count}</span>
      )}
    </button>
  );
}

// Horizontally scrolling chip strip; bleeds to the screen edge so the last chip
// visibly runs off, which is the cue that it scrolls.
export function ChipRow({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "-mx-4 flex gap-2 overflow-x-auto px-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}
