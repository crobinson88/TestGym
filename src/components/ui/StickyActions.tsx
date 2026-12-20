import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// The form's bottom bar: the save action always in the thumb zone, with an
// optional live summary of what will be saved. Forms that use it should leave
// `pb-40` of room so the last field never hides behind it.
export function StickyActions({ summary, children, className }: { summary?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 px-4 pt-3 backdrop-blur",
        "pb-[max(1rem,env(safe-area-inset-bottom))] lg:left-60",
        className,
      )}
    >
      <div className="mx-auto flex max-w-[760px] flex-col gap-2">
        {summary && <div className="flex items-center justify-between gap-2 text-sm text-muted">{summary}</div>}
        <div className="flex gap-2">{children}</div>
      </div>
    </div>
  );
}
