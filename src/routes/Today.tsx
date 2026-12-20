import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cigarette, CigaretteOff, Dumbbell, Plus, Repeat2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DailyGoals } from "@/components/DailyGoals";
import { PageHeader } from "@/components/ui/PageHeader";
import { DayNav } from "@/components/ui/DayNav";
import { ListCard, ListRow } from "@/components/ui/ListRow";
import { Disclosure } from "@/components/ui/Field";
import { Ring } from "@/components/ui/Ring";
import { Sheet } from "@/components/ui/Sheet";
import { syncEngine } from "@/lib/sync";
import {
  useExercises,
  useCategories,
  useCardioSessionsForDate,
  useScoreForDate,
  useSetsForDate,
  useSmokingForDate,
  useMetActivities,
} from "@/lib/hooks";
import { useWorkHoursOnDate } from "@/lib/timeHooks";
import { formatHours } from "@/lib/time";
import { ACTION_TARGET, PRIORITY_TARGET, useDayCompletion } from "@/modules/tdl";
import { useFoodEntriesForDate, useFoodGoals } from "@/modules/food_diary/hooks";
import { useStreaks } from "@/modules/streaks/hooks";
import { ROLLING_HOURS_TARGET } from "@/modules/habits/compute";
import { cn, formatVolume, formatWeight, todayIsoDate } from "@/lib/utils";

const INT_FMT = new Intl.NumberFormat();
const DAILY_HOURS_TARGET = ROLLING_HOURS_TARGET / 7;

type DaySet = NonNullable<ReturnType<typeof useSetsForDate>>[number];
type Notice = { message: string; undo?: () => void };

export function Today() {
  const today = todayIsoDate();
  const [selectedDate, setSelectedDate] = useState(today);
  const isToday = selectedDate === today;
  const [openExercise, setOpenExercise] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const sets = useSetsForDate(selectedDate);
  const exercises = useExercises();
  const categories = useCategories();
  const cardio = useCardioSessionsForDate(selectedDate);
  const activities = useMetActivities();
  const score = useScoreForDate(selectedDate);
  const smoked = useSmokingForDate(selectedDate);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  if (
    sets === undefined ||
    exercises === undefined ||
    categories === undefined ||
    cardio === undefined ||
    activities === undefined ||
    score === undefined ||
    smoked === undefined
  ) {
    return <div className="p-6 text-center text-muted">Loading...</div>;
  }

  const exById = new Map(exercises.map((e) => [e.id, e]));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const activityById = new Map(activities.map((a) => [a.id, a]));

  const grouped = new Map<string, { exerciseId: string; exercise: string; category: string; sets: DaySet[] }>();
  for (const s of sets) {
    const entry = grouped.get(s.exercise_id) ?? {
      exerciseId: s.exercise_id,
      exercise: exById.get(s.exercise_id)?.name ?? "Unknown",
      category: catById.get(s.category_id)?.name ?? "",
      sets: [],
    };
    entry.sets.push(s);
    grouped.set(s.exercise_id, entry);
  }
  const groups = Array.from(grouped.values()).sort((a, b) => a.exercise.localeCompare(b.exercise));
  const open = openExercise ? grouped.get(openExercise) ?? null : null;
  const lastSet = [...sets].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  const nothingLogged = sets.length === 0 && cardio.length === 0;

  async function repeat(s: DaySet) {
    const row = await syncEngine.mutations.addSet({
      exercise_id: s.exercise_id,
      category_id: s.category_id,
      weight: s.weight,
      reps: s.reps,
      weight_unit: s.weight_unit,
      performed_at: selectedDate,
    });
    setNotice({
      message: `Logged ${formatWeight(s.weight)} × ${s.reps}`,
      undo: () => void syncEngine.mutations.deleteSet(row.id),
    });
  }

  async function removeSet(s: DaySet) {
    await syncEngine.mutations.deleteSet(s.id);
    setNotice({
      message: `Deleted ${formatWeight(s.weight)} × ${s.reps}`,
      undo: () => void syncEngine.mutations.restoreSet(s.id),
    });
  }

  return (
    <div className="pb-6">
      <PageHeader title="Today" />

      <div className="space-y-4 px-4">
        <DayNav value={selectedDate} onChange={setSelectedDate} max={today} />

        <GlanceStrip date={selectedDate} score={score.total} />

        <SmokingRow date={selectedDate} smoked={smoked} isToday={isToday} />

        {nothingLogged ? (
          <div className="space-y-4 rounded-2xl border border-line bg-surface px-4 py-8 text-center">
            <p className="text-muted">{isToday ? "No sets logged yet today." : "Nothing logged on this day."}</p>
            {isToday && (
              <Link to="/add" className="inline-block">
                <Button size="lg" className="px-8">
                  <Plus className="mr-2 h-5 w-5" />
                  Log your first set
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <>
            {groups.length > 0 && (
              <ListCard
                title="Gym"
                action={
                  <span className="text-sm tabular-nums text-muted">
                    {sets.length} {sets.length === 1 ? "set" : "sets"} · {INT_FMT.format(Math.round(score.liftingVolume))} lb
                  </span>
                }
              >
                {groups.map((g) => {
                  const best = g.sets.reduce((b, s) => (s.weight * s.reps > b.weight * b.reps ? s : b), g.sets[0]);
                  const vol = g.sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
                  return (
                    <ListRow
                      key={g.exerciseId}
                      lead={
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface2 text-accent">
                          <Dumbbell className="h-5 w-5" />
                        </span>
                      }
                      title={g.exercise}
                      detail={`${g.category ? `${g.category} · ` : ""}${g.sets.length} ${g.sets.length === 1 ? "set" : "sets"} · best ${formatWeight(best.weight)} × ${best.reps}`}
                      right={<span className="text-sm font-semibold tabular-nums">{formatVolume(vol)}</span>}
                      chevron
                      onClick={() => setOpenExercise(g.exerciseId)}
                    />
                  );
                })}
              </ListCard>
            )}

            {lastSet && (
              <Button variant="secondary" size="lg" className="w-full" onClick={() => repeat(lastSet)}>
                <Repeat2 className="mr-2 h-5 w-5 text-accent" />
                Repeat {formatWeight(lastSet.weight)} × {lastSet.reps} on {exById.get(lastSet.exercise_id)?.name ?? "last exercise"}
              </Button>
            )}

            {cardio.length > 0 && (
              <ListCard
                title="Cardio"
                action={<span className="text-sm tabular-nums text-muted">{score.cardioMinutes} min</span>}
              >
                {cardio.map((c, i) => (
                  <CardioRow
                    key={c.id}
                    sessionId={c.id}
                    index={i + 1}
                    activityName={activityById.get(c.activity_id)?.name ?? "Activity"}
                    minutes={c.minutes}
                    metMinutes={c.met_minutes ?? c.met_value_snapshot * c.minutes}
                    distance={c.distance}
                    calories={c.calories}
                  />
                ))}
              </ListCard>
            )}
          </>
        )}

        <TodoGoals date={selectedDate} />
      </div>

      <Sheet
        open={!!open}
        onClose={() => setOpenExercise(null)}
        title={open?.exercise ?? ""}
        subtitle={open ? `${open.category ? `${open.category} · ` : ""}${formatVolume(open.sets.reduce((s, x) => s + x.weight * x.reps, 0))}` : undefined}
        footer={
          open && (
            <Button size="lg" className="w-full" onClick={() => repeat(open.sets[open.sets.length - 1])}>
              <Repeat2 className="mr-2 h-5 w-5" />
              Repeat {formatWeight(open.sets[open.sets.length - 1].weight)} × {open.sets[open.sets.length - 1].reps}
            </Button>
          )
        }
      >
        {open && (
          <ul className="divide-y divide-line px-4">
            {open.sets.map((s, i) => (
              <li key={s.id} className="flex min-h-[56px] items-center gap-3">
                <span className="w-8 text-sm text-muted">#{i + 1}</span>
                <span className="flex-1 text-lg font-medium tabular-nums">
                  {formatWeight(s.weight)} × {s.reps}
                </span>
                <span className="text-sm tabular-nums text-muted">{formatVolume(s.weight * s.reps)}</span>
                <button
                  type="button"
                  onClick={() => removeSet(s)}
                  aria-label={`Delete set ${i + 1}`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface2 hover:text-danger"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      {notice && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface2 px-4 py-3 shadow-lg lg:bottom-6 lg:left-60"
        >
          <span className="min-w-0 flex-1 truncate text-sm">{notice.message}</span>
          {notice.undo && (
            <button
              type="button"
              onClick={() => {
                notice.undo?.();
                setNotice(null);
              }}
              className="h-9 shrink-0 rounded-lg px-3 text-sm font-semibold text-accent hover:bg-surface"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Four figures at a glance, each a door into its module.
function GlanceStrip({ date, score }: { date: string; score: number }) {
  const completion = useDayCompletion(date);
  const hours = useWorkHoursOnDate(date);
  const food = useFoodEntriesForDate(date);
  const goals = useFoodGoals();
  const kcal = food?.reduce((s, e) => s + Number(e.calories), 0) ?? 0;
  const kcalGoal = goals?.calorie_goal ?? null;
  const dateQuery = date === todayIsoDate() ? "" : `?date=${date}`;

  const tiles = [
    {
      to: "/dashboard",
      label: "Score",
      center: score >= 1000 ? `${(score / 1000).toFixed(1)}k` : String(Math.round(score)),
      detail: "MET-min",
      value: null,
      tone: "accent" as const,
    },
    {
      to: date === todayIsoDate() ? "/tdl" : `/tdl/${date}`,
      label: "Tasks",
      center: completion ? String(completion.done) : "—",
      detail: completion?.total ? `of ${completion.total} done` : "none today",
      value: completion?.total ? completion.ratio : 0,
      tone: completion && completion.total > 0 && completion.done === completion.total ? ("success" as const) : ("accent" as const),
    },
    {
      to: "/time",
      label: "Hours",
      center: hours === undefined ? "—" : formatHours(Math.round(hours * 10) / 10),
      detail: "h worked",
      value: hours ? hours / DAILY_HOURS_TARGET : 0,
      tone: (hours ?? 0) >= DAILY_HOURS_TARGET ? ("success" as const) : ("accent" as const),
    },
    {
      to: `/food${dateQuery}`,
      label: "Food",
      center: kcal >= 1000 ? `${(kcal / 1000).toFixed(1)}k` : String(kcal),
      detail: kcalGoal ? `of ${kcalGoal >= 1000 ? `${(kcalGoal / 1000).toFixed(1)}k` : kcalGoal} kcal` : "kcal",
      value: kcalGoal ? kcal / kcalGoal : 0,
      tone: kcalGoal && kcal > kcalGoal ? ("warn" as const) : ("accent" as const),
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-2">
      {tiles.map((t) => (
        <Link
          key={t.label}
          to={t.to}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface px-1 py-3 transition hover:bg-surface2 active:scale-[0.98]"
        >
          <Ring value={t.value} tone={t.tone} label={`${t.label}: ${t.center} ${t.detail}`}>
            {t.center}
          </Ring>
          <span className="text-sm font-semibold">{t.label}</span>
          <span className="w-full truncate px-1 text-center text-xs text-muted">{t.detail}</span>
        </Link>
      ))}
    </div>
  );
}

function SmokingRow({ date, smoked, isToday }: { date: string; smoked: boolean | null; isToday: boolean }) {
  const streaks = useStreaks();
  const streak = streaks?.find((s) => s.key === "smoke_free");

  async function set(next: boolean) {
    // Tapping the active choice again clears the mark for the day.
    await syncEngine.mutations.setSmoked(date, smoked === next ? null : next);
  }

  const line =
    streak && isToday && streak.current > 0
      ? `${streak.current}-day streak · best ${streak.best}`
      : smoked === null
        ? "Not marked yet"
        : smoked
          ? "Smoking day"
          : "Smoke-free";

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-base font-semibold">Smoking</div>
        <div className="truncate text-sm text-muted">{line}</div>
      </div>
      <button
        type="button"
        onClick={() => set(false)}
        aria-pressed={smoked === false}
        aria-label="Smoke-free"
        title="Smoke-free"
        className={cn(
          "flex h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition",
          smoked === false ? "border-success bg-success/15 text-success" : "border-line text-muted hover:bg-surface2",
        )}
      >
        <CigaretteOff className="h-4 w-4" />
        <span>Free</span>
      </button>
      <button
        type="button"
        onClick={() => set(true)}
        aria-pressed={smoked === true}
        aria-label="Smoked"
        title="Smoked"
        className={cn(
          "flex h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition",
          smoked === true ? "border-danger bg-danger/15 text-danger" : "border-line text-muted hover:bg-surface2",
        )}
      >
        <Cigarette className="h-4 w-4" />
        <span>Smoked</span>
      </button>
    </div>
  );
}

function TodoGoals({ date }: { date: string }) {
  const c = useDayCompletion(date);
  const summary = c
    ? `Action items ${c.active}/${ACTION_TARGET} · Priority ${c.priorityActive}/${PRIORITY_TARGET} · Did anyway ${c.reluctantDone}/${c.reluctantTotal}`
    : undefined;
  return (
    <Disclosure title="To-do goals & hours" summary={summary}>
      <DailyGoals date={date} bare />
    </Disclosure>
  );
}

function CardioRow({
  sessionId,
  index,
  activityName,
  minutes,
  metMinutes,
  distance,
  calories,
}: {
  sessionId: string;
  index: number;
  activityName: string;
  minutes: number;
  metMinutes: number;
  distance: number | null;
  calories: number | null;
}) {
  const [confirm, setConfirm] = useState(false);

  return (
    <ListRow
      title={activityName}
      detail={`${minutes} min${distance != null ? ` · ${distance} dist` : ""}${
        calories != null ? ` · ${calories} kcal` : ` · ${Math.round(metMinutes)} MET-min`
      }`}
      right={
        confirm ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => syncEngine.mutations.deleteCardioSession(sessionId)}
              className="h-11 rounded-xl bg-danger px-3 text-sm font-medium text-bg"
            >
              Delete
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="h-11 rounded-xl bg-surface2 px-3 text-sm text-text">
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirm(true)}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface2"
            aria-label={`Delete cardio session ${index}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )
      }
    />
  );
}
