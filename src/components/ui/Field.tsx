import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// One form field: label above, plain-language error (or hint) underneath.
// `as="div"` for groups of buttons, which mustn't sit inside a <label>.
export function Field({
  label,
  hint,
  error,
  children,
  as = "label",
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  as?: "label" | "div";
  className?: string;
}) {
  const Tag = as;
  return (
    <Tag className={cn("block space-y-2", className)}>
      <span className="block text-sm font-medium">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="block text-sm text-warn">
          {error}
        </span>
      ) : hint ? (
        <span className="block text-sm text-muted">{hint}</span>
      ) : null}
    </Tag>
  );
}

// A folded section for the optional parts of a form, so the required fields
// fit one screen. Opens itself when it already holds something.
export function Disclosure({
  title,
  summary,
  defaultOpen = false,
  children,
  className,
}: {
  title: ReactNode;
  summary?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className={cn("rounded-2xl border border-line bg-surface", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-semibold">{title}</span>
          {summary && <span className="truncate text-sm text-muted">{summary}</span>}
        </span>
        <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div id={id} className="space-y-5 border-t border-line px-4 pb-4 pt-4">
          {children}
        </div>
      )}
    </section>
  );
}
