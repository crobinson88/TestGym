import { lazy, Suspense, useState } from "react";
import { ChevronDown, Plus, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DayNav } from "@/components/ui/DayNav";
import { Ring } from "@/components/ui/Ring";
import { cn } from "@/lib/utils";
import type { LocalTdlDay, LocalTdlItem } from "../types";
import { dayCompletion } from "../hooks";
import { useCategories } from "../categories";
import { UNCATEGORISED, UNCATEGORISED_KEY } from "../sections";
import { isSnoozed } from "../snooze";
import { TargetPies } from "./TargetPies";
import { useWeekCompletedCount } from "../completions";

const PlanMyDaySheet = lazy(() => import("./PlanMyDaySheet").then((m) => ({ default: m.PlanMyDaySheet })));
const NewTaskDialog = lazy(() => import("./NewTaskDialog").then((m) => ({ default: m.NewTaskDialog })));

// The day's progress at a glance (tap for the target pies and per-category
// counts), the day picker, and the two things you start a day with: planning
// it, and adding to it. Every planning tool lives in the Plan my day sheet.
export function DayHeader({
  snapshot_date,
  items,
  completionItems,
  onNavigate,
}: {
  snapshot_date: string;
  items: LocalTdlItem[];
  completionItems: LocalTdlItem[];
  day: LocalTdlDay | null;
  onNavigate: (next: string) => void;
}) {
  const c = dayCompletion(completionItems);
  const categories = useCategories();
  const completedThisWeek = useWeekCompletedCount(snapshot_date);
  const [expanded, setExpanded] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  const liveKeys = new Set(categories.map((s) => s.key));
  const openBySection = new Map<string, number>();
  for (const s of categories) openBySection.set(s.key, 0);
  for (const i of items) {
    if (i.is_recurring || isSnoozed(i)) continue;
    if (i.status === "open" || i.status === "worked_today" || i.status === "ready_for_testing") {
      const key = liveKeys.has(i.section) ? i.section : UNCATEGORISED_KEY;
      openBySection.set(key, (openBySection.get(key) ?? 0) + 1);
    }
  }
  const chipCategories =
    (openBySection.get(UNCATEGORISED_KEY) ?? 0) > 0 ? [...categories, UNCATEGORISED] : categories;

  return (
    <header className="space-y-3 border-b border-line px-4 pb-3 pt-3">
      <div className="rounded-2xl border border-line bg-surface">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex w-full items-center gap-3 px-4 py-3 text-left"
        >
          <Ring
            value={c.total === 0 ? 0 : c.activeRatio}
            size={52}
            tone={c.total > 0 && c.done === c.total ? "success" : "accent"}
            label={`${c.active} of ${c.total} active`}
          >
            {c.total === 0 ? "—" : `${Math.round(c.activeRatio * 100)}%`}
          </Ring>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-base font-semibold">
              {c.total === 0 ? "Nothing on the list yet" : `${c.done} of ${c.total} done · ${c.active} active`}
            </span>
            <span className="truncate text-sm text-muted">
              Priority {c.priorityActive}/{c.priorityTotal} · Did anyway {c.reluctantDone}/{c.reluctantTotal}
            </span>
          </span>
          <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted transition-transform", expanded && "rotate-180")} aria-hidden />
        </button>
        {expanded && (
          <div className="space-y-3 border-t border-line px-4 pb-4 pt-3">
            <TargetPies
              engaged={c.active}
              priorityEngaged={c.priorityActive}
              reluctantDone={c.reluctantDone}
              reluctantTotal={c.reluctantTotal}
            />
            <div className="flex flex-wrap gap-2">
              {chipCategories.map((s) => (
                <span
                  key={s.key}
                  className="rounded-full bg-surface2 px-2.5 py-1 text-xs tabular-nums text-muted"
                  title={`${s.label}: ${openBySection.get(s.key) ?? 0} open`}
                >
                  {s.label}: {openBySection.get(s.key) ?? 0} open
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <DayNav value={snapshot_date} onChange={onNavigate} />

      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={() => setPlanOpen(true)}>
          <Wand2 className="mr-2 h-5 w-5 text-accent" /> Plan my day
        </Button>
        <Button size="lg" onClick={() => setAdding(true)}>
          <Plus className="mr-2 h-5 w-5" /> Add task
        </Button>
      </div>

      <Suspense fallback={null}>
        {planOpen && (
          <PlanMyDaySheet
            open={planOpen}
            onClose={() => setPlanOpen(false)}
            snapshot_date={snapshot_date}
            items={items}
            categories={categories}
            completedThisWeek={completedThisWeek ?? 0}
          />
        )}
        {adding && <NewTaskDialog date={snapshot_date} onClose={() => setAdding(false)} />}
      </Suspense>
    </header>
  );
}
