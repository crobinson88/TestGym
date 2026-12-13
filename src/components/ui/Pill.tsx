import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type PillTone = "neutral" | "accent" | "success" | "warn" | "danger";

const TONES: Record<PillTone, string> = {
  neutral: "bg-surface2 text-muted",
  accent: "bg-accent/15 text-accent",
  success: "bg-success/15 text-success",
  warn: "bg-warn/15 text-warn",
  danger: "bg-danger/15 text-danger",
};

// Status token. Always carries text, so colour is never the only signal.
export function Pill({ tone = "neutral", children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold", TONES[tone], className)}>
      {children}
    </span>
  );
}
