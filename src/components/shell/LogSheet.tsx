import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { CheckSquare, Clock, Dumbbell, Heart, Repeat, UtensilsCrossed, Wallet, type LucideIcon } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { ListCard, ListRow } from "@/components/ui/ListRow";
import { Pill } from "@/components/ui/Pill";
import { db } from "@/lib/db";
import { syncEngine } from "@/lib/sync";
import { recentFoods } from "@/modules/food_diary/compute";

export interface LogNotice {
  message: string;
  undo?: () => Promise<void> | void;
}

interface LogSheetProps {
  open: boolean;
  onClose: () => void;
  onNewTask: () => void;
  onLogged: (notice: LogNotice) => void;
}

interface Tile {
  label: string;
  sub: string;
  icon: LucideIcon;
  to?: string;
  action?: "task";
}

const TILES: readonly Tile[] = [
  { label: "Set", sub: "Weights", icon: Dumbbell, to: "/add" },
  { label: "Cardio", sub: "Run, row, ride", icon: Heart, to: "/add-cardio" },
  { label: "Food", sub: "AI or library", icon: UtensilsCrossed, to: "/food/add" },
  { label: "Task", sub: "To-do list", icon: CheckSquare, action: "task" },
  { label: "Expense", sub: "Receipt or amount", icon: Wallet, to: "/expenses/add" },
  { label: "Time", sub: "Block of hours", icon: Clock, to: "/time" },
];

// The newest set (to repeat it) and the newest library food (to log it again).
function useRepeats() {
  return useLiveQuery(async () => {
    const sets = (await db.sets.orderBy("performed_at").reverse().limit(60).toArray())
      .filter((s) => !s.deleted_at)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const last = sets[0];
    const exercise = last ? await db.exercises.get(last.exercise_id) : undefined;
    const entries = (await db.food_entries.orderBy("entry_date").reverse().limit(300).toArray()).filter((e) => !e.deleted_at);
    const food = recentFoods(entries, { limit: 1 })[0];
    return {
      set: last && exercise && !exercise.deleted_at ? { row: last, name: exercise.name } : undefined,
      food,
    };
  }, []);
}

export default function LogSheet({ open, onClose, onNewTask, onLogged }: LogSheetProps) {
  const repeats = useRepeats();

  async function repeatSet() {
    const s = repeats?.set;
    if (!s) return;
    const row = await syncEngine.mutations.addSet({
      exercise_id: s.row.exercise_id,
      category_id: s.row.category_id,
      weight: Number(s.row.weight),
      reps: s.row.reps,
      weight_unit: s.row.weight_unit,
    });
    onClose();
    onLogged({
      message: `Logged ${s.name} · ${Number(s.row.weight)} × ${s.row.reps}`,
      undo: () => syncEngine.mutations.deleteSet(row.id),
    });
  }

  async function repeatFood() {
    const f = repeats?.food;
    if (!f) return;
    const row = await syncEngine.mutations.addFoodEntry({ name: f.name, calories: f.calories, protein: f.protein });
    onClose();
    onLogged({
      message: `Logged ${f.name} · ${f.calories} kcal`,
      undo: () => syncEngine.mutations.deleteFoodEntry(row.id),
    });
  }

  const tileCls =
    "flex h-[88px] items-center gap-3 rounded-2xl border border-line bg-bg p-3.5 text-left transition hover:bg-surface2 active:scale-[0.98]";

  return (
    <Sheet open={open} onClose={onClose} title="Log something">
      <div className="grid grid-cols-2 gap-2 px-4">
        {TILES.map((t) => {
          const Icon = t.icon;
          const body = (
            <>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <Icon className="h-[22px] w-[22px]" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-base font-semibold">{t.label}</span>
                <span className="truncate text-xs text-muted">{t.sub}</span>
              </span>
            </>
          );
          if (t.action === "task")
            return (
              <button
                key={t.label}
                type="button"
                className={tileCls}
                onClick={() => {
                  onClose();
                  onNewTask();
                }}
              >
                {body}
              </button>
            );
          return (
            <Link key={t.label} to={t.to!} onClick={onClose} className={tileCls}>
              {body}
            </Link>
          );
        })}
      </div>
      {(repeats?.set || repeats?.food) && (
        <div className="flex flex-col gap-2 px-4 pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">One tap again</h3>
          <ListCard>
            {repeats.set && (
              <ListRow
                onClick={repeatSet}
                lead={<Repeat className="h-5 w-5 text-muted" aria-hidden />}
                title={`${repeats.set.name} · ${Number(repeats.set.row.weight)} × ${repeats.set.row.reps}`}
                detail="Your last set"
                right={<Pill tone="accent">Log</Pill>}
                ariaLabel={`Log ${repeats.set.name} ${Number(repeats.set.row.weight)} by ${repeats.set.row.reps} again`}
              />
            )}
            {repeats.food && (
              <ListRow
                onClick={repeatFood}
                lead={<Repeat className="h-5 w-5 text-muted" aria-hidden />}
                title={`${repeats.food.name} · ${repeats.food.calories} kcal`}
                detail="From your food library"
                right={<Pill tone="accent">Log</Pill>}
                ariaLabel={`Log ${repeats.food.name} again`}
              />
            )}
          </ListCard>
        </div>
      )}
    </Sheet>
  );
}
