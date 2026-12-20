import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface ListRowProps {
  title: ReactNode;
  detail?: ReactNode;
  lead?: ReactNode;
  right?: ReactNode;
  chevron?: boolean;
  to?: string;
  onClick?: () => void;
  disabled?: boolean;
  strike?: boolean;
  className?: string;
  ariaLabel?: string;
}

// The one list row: lead, title, grey detail line, right slot. Becomes a link or
// a button when given `to` / `onClick`, so the whole row is the tap target.
export function ListRow({ title, detail, lead, right, chevron, to, onClick, disabled, strike, className, ariaLabel }: ListRowProps) {
  const inner = (
    <>
      {lead && <span className="flex shrink-0 items-center">{lead}</span>}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span className={cn("truncate text-base font-semibold", strike && "text-muted line-through")}>{title}</span>
        {detail && <span className="truncate text-sm text-muted">{detail}</span>}
      </span>
      {right}
      {chevron && <ChevronRight className="h-[18px] w-[18px] shrink-0 text-muted" aria-hidden />}
    </>
  );
  const cls = cn(
    "flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5",
    (to || onClick) && "transition hover:bg-surface2/60 active:bg-surface2",
    disabled && "pointer-events-none opacity-40",
    className,
  );
  if (to) return <Link to={to} className={cls} aria-label={ariaLabel}>{inner}</Link>;
  if (onClick)
    return (
      <button type="button" onClick={onClick} disabled={disabled} className={cls} aria-label={ariaLabel}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

export function ListCard({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-line bg-surface", className)}>
      {title && (
        <div className="flex items-center justify-between px-4 pb-1.5 pt-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</h2>
          {action}
        </div>
      )}
      <div className={cn("divide-y divide-line", title && "border-t border-line")}>{children}</div>
    </section>
  );
}
