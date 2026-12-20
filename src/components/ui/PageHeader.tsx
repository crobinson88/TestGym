import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  // A path, or true for history back.
  back?: string | boolean;
  // Overrides `back`'s navigation, e.g. to step back inside a multi-step form.
  onBack?: () => void;
  className?: string;
}

export function PageHeader({ title, subtitle, actions, back, onBack, className }: PageHeaderProps) {
  const navigate = useNavigate();
  return (
    <header className={cn("flex items-center gap-2 px-4 pb-2 pt-3", className)}>
      {(back || onBack) && (
        <button
          type="button"
          aria-label="Back"
          onClick={() => (onBack ? onBack() : typeof back === "string" ? navigate(back) : navigate(-1))}
          className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-text hover:bg-surface2"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className={cn("truncate font-bold leading-tight", back || onBack ? "text-xl" : "text-[28px]")}>{title}</h1>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function IconButton({
  label,
  children,
  onClick,
  className,
  disabled,
}: {
  label: string;
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line text-text transition hover:bg-surface2 active:scale-[0.97] disabled:opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}
