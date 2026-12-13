import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, cn, prettyDate, todayIsoDate } from "@/lib/utils";

interface DayNavProps {
  value: string;
  onChange: (iso: string) => void;
  // Latest pickable day (inclusive), e.g. today for logs that can't be in the future.
  max?: string;
  className?: string;
}

export function dayLabel(iso: string, today = todayIsoDate()): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, -1)) return "Yesterday";
  if (iso === addDays(today, 1)) return "Tomorrow";
  return prettyDate(iso);
}

// ‹ date › with the date itself opening the native picker (an invisible input
// laid over it, so iOS shows its wheel on a real tap).
export function DayNav({ value, onChange, max, className }: DayNavProps) {
  const today = todayIsoDate();
  const atMax = max !== undefined && value >= max;
  const label = dayLabel(value, today);
  const sub = label === prettyDate(value) ? null : prettyDate(value);
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <button
        type="button"
        aria-label="Previous day"
        onClick={() => onChange(addDays(value, -1))}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-text hover:bg-surface2"
      >
        <ChevronLeft className="h-[22px] w-[22px]" />
      </button>
      <label className="relative flex h-11 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center rounded-xl hover:bg-surface2">
        <span className="flex items-center gap-1.5 text-base font-semibold">
          {label}
          <ChevronDown className="h-4 w-4 text-muted" aria-hidden />
        </span>
        {sub && <span className="text-xs text-muted">{sub}</span>}
        <input
          type="date"
          aria-label="Pick a day"
          value={value}
          max={max}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      {value !== today && (
        <button
          type="button"
          onClick={() => onChange(max !== undefined && today > max ? max : today)}
          className="h-9 shrink-0 rounded-full border border-line px-3 text-sm font-medium text-muted hover:text-text"
        >
          Today
        </button>
      )}
      <button
        type="button"
        aria-label="Next day"
        disabled={atMax}
        onClick={() => onChange(addDays(value, 1))}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-text hover:bg-surface2 disabled:opacity-30"
      >
        <ChevronRight className="h-[22px] w-[22px]" />
      </button>
    </div>
  );
}

interface DateChipsProps {
  value: string;
  onChange: (iso: string) => void;
  max?: string;
  label?: string;
  className?: string;
}

// Today / Yesterday as one tap, anything else from the native picker.
export function DateChips({ value, onChange, max, label = "Date", className }: DateChipsProps) {
  const today = todayIsoDate();
  const yesterday = addDays(today, -1);
  const custom = value !== today && value !== yesterday;
  const chip = (on: boolean) =>
    cn(
      "relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition",
      on ? "border-accent bg-accent/10 text-accent" : "border-line text-text hover:bg-surface2",
    );
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      <button type="button" aria-pressed={value === today} className={chip(value === today)} onClick={() => onChange(today)}>
        Today
      </button>
      <button type="button" aria-pressed={value === yesterday} className={chip(value === yesterday)} onClick={() => onChange(yesterday)}>
        Yesterday
      </button>
      <label className={cn(chip(custom), "cursor-pointer")}>
        <CalendarDays className="h-4 w-4" aria-hidden />
        {custom ? prettyDate(value) : "Pick a date"}
        <input
          type="date"
          aria-label={`${label}: pick a date`}
          value={value}
          max={max}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}
