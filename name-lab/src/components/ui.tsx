"use client";

import { AlertTriangle, Check, CircleHelp, Loader2, X } from "lucide-react";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent-strong text-white hover:bg-accent-press active:bg-accent-press",
  secondary: "bg-white text-ink border border-line hover:bg-surface active:bg-line",
  ghost: "text-accent-strong hover:bg-accent-soft active:bg-accent-soft",
  danger: "bg-white text-error-text border border-line hover:bg-bad-soft",
};

export function Button({
  variant = "secondary",
  loading,
  icon,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-detail font-semibold transition-colors duration-150 ease-out",
        "disabled:cursor-not-allowed disabled:opacity-40",
        VARIANTS[variant],
        className,
      )}
    >
      {loading ? <Loader2 aria-hidden className="size-5 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = "secondary", icon, children, external, className }: {
  href: string;
  variant?: Variant;
  icon?: ReactNode;
  children: ReactNode;
  external?: boolean;
  className?: string;
}) {
  const cls = cx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-detail font-semibold transition-colors duration-150",
    VARIANTS[variant],
    className,
  );
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {icon}
      {children}
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  ) : (
    <Link href={href} className={cls}>
      {icon}
      {children}
    </Link>
  );
}

export type Tone = "ok" | "warn" | "bad" | "neutral" | "busy";

const TONES: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  neutral: "bg-gray-100 text-gray-700",
  busy: "bg-accent-soft text-accent-press",
};

const TONE_ICON: Record<Tone, ReactNode> = {
  ok: <Check aria-hidden className="size-3.5" strokeWidth={2.5} />,
  warn: <AlertTriangle aria-hidden className="size-3.5" />,
  bad: <X aria-hidden className="size-3.5" strokeWidth={2.5} />,
  neutral: <CircleHelp aria-hidden className="size-3.5" />,
  busy: <Loader2 aria-hidden className="size-3.5 animate-spin" />,
};

export function Pill({ tone, children, label }: { tone: Tone; children: ReactNode; label?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-1 text-caption font-semibold whitespace-nowrap", TONES[tone])}>
      {TONE_ICON[tone]}
      {label && <span className="font-normal">{label}:</span>}
      {children}
    </span>
  );
}

export function Chip({ selected, onClick, children, count, disabled }: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-detail font-semibold transition-colors duration-150",
        "disabled:cursor-not-allowed disabled:opacity-40",
        selected ? "border-accent bg-accent-soft text-accent-press" : "border-line bg-white text-ink hover:bg-surface",
      )}
    >
      {selected && <Check aria-hidden className="size-4" />}
      {children}
      {count !== undefined && (
        <span className={cx("rounded-full px-2 text-caption", selected ? "bg-white text-accent-press" : "bg-surface text-muted")}>{count}</span>
      )}
    </button>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string; count?: number; disabled?: boolean }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      {options.map((o) => (
        <Chip key={o.value} selected={value === o.value} onClick={() => onChange(o.value)} count={o.count} disabled={o.disabled}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}

export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx("rounded-2xl border border-line bg-white p-6", className)}>
      {children}
    </div>
  );
}

export function StepIndicator({ step }: { step: 1 | 2 }) {
  return (
    <div className="mb-4 flex items-center gap-4" aria-label={`Step ${step} of 2`}>
      <span className="text-caption font-semibold tracking-wide text-muted uppercase">Step {step} of 2</span>
      <div className="flex gap-1" aria-hidden>
        <span className="h-1 w-8 rounded-full bg-accent" />
        <span className={cx("h-1 w-8 rounded-full", step === 2 ? "bg-accent" : "bg-line")} />
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <div className="mb-4 text-muted">{icon}</div>
      <h2 className="text-section">{title}</h2>
      <p className="mt-2 max-w-md text-detail text-muted">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-error bg-bad-soft px-4 py-2 text-detail text-bad">
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("animate-shimmer rounded-xl bg-line", className)} />;
}
