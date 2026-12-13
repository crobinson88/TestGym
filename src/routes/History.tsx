import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Field } from "@/components/ui/Field";
import { ListCard, ListRow } from "@/components/ui/ListRow";
import { PageHeader } from "@/components/ui/PageHeader";
import { db } from "@/lib/db";
import { useCategories, useExercises } from "@/lib/hooks";
import { addDays, formatFull, formatWeight, relativeDay, todayIsoDate } from "@/lib/utils";

interface PerExerciseSummary {
  prWeight: number;
  prReps: number;
  lastSession: string;
  sessionCount: number;
}

interface HistoryData {
  summaries: Map<string, PerExerciseSummary>;
  totalVolume: number;
  totalSets: number;
}

function useHistoryData(from: string, to: string): HistoryData | undefined {
  return useLiveQuery(async () => {
    const all = await db.sets.toArray();
    const live = all.filter(
      (s) =>
        !s.deleted_at &&
        (from ? s.performed_at >= from : true) &&
        (to ? s.performed_at <= to : true),
    );
    const out = new Map<string, PerExerciseSummary>();
    const sessionsByEx = new Map<string, Set<string>>();
    let totalVolume = 0;
    for (const s of live) {
      const prev = out.get(s.exercise_id) ?? {
        prWeight: 0,
        prReps: 0,
        lastSession: "",
        sessionCount: 0,
      };
      if (s.weight > prev.prWeight) prev.prWeight = s.weight;
      if (s.reps > prev.prReps) prev.prReps = s.reps;
      if (s.performed_at > prev.lastSession) prev.lastSession = s.performed_at;
      out.set(s.exercise_id, prev);

      const set = sessionsByEx.get(s.exercise_id) ?? new Set();
      set.add(s.performed_at);
      sessionsByEx.set(s.exercise_id, set);

      totalVolume += s.weight * s.reps;
    }
    for (const [id, set] of sessionsByEx) {
      const prev = out.get(id);
      if (prev) prev.sessionCount = set.size;
    }
    return { summaries: out, totalVolume, totalSets: live.length };
  }, [from, to]);
}

type RangePreset = "all" | "3m" | "1m" | "custom";

const PRESETS: { key: RangePreset; label: string; days?: number }[] = [
  { key: "all", label: "All time" },
  { key: "3m", label: "3 months", days: 91 },
  { key: "1m", label: "1 month", days: 30 },
  { key: "custom", label: "Custom" },
];

export function History() {
  const categories = useCategories();
  const exercises = useExercises();
  const [preset, setPreset] = useState<RangePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const days = PRESETS.find((p) => p.key === preset)?.days;
  const from = preset === "custom" ? customFrom : days ? addDays(todayIsoDate(), -days) : "";
  const to = preset === "custom" ? customTo : "";
  const data = useHistoryData(from, to);

  const grouped = useMemo(() => {
    if (!categories || !exercises) return [];
    return categories.map((cat) => ({
      category: cat,
      exercises: exercises.filter((e) => e.category_id === cat.id),
    }));
  }, [categories, exercises]);

  if (!categories || !exercises || !data) {
    return <div className="p-6 text-center text-muted">Loading...</div>;
  }

  const { summaries } = data;
  const rangeLabel = preset === "custom" ? (from || to ? "custom range" : "all time") : PRESETS.find((p) => p.key === preset)!.label.toLowerCase();

  return (
    <div className="pb-24">
      <PageHeader title="History" subtitle="Tap an exercise to see its chart" />

      <div className="space-y-5 px-4">
        <ChipRow label="Date range">
          {PRESETS.map((p) => (
            <Chip key={p.key} active={preset === p.key} onClick={() => setPreset(p.key)}>
              {p.label}
            </Chip>
          ))}
        </ChipRow>

        {preset === "custom" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">
              <input
                type="date"
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-base text-text"
                aria-label="From date"
              />
            </Field>
            <Field label="To">
              <input
                type="date"
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-12 w-full rounded-xl border border-line bg-surface px-3 text-base text-text"
                aria-label="To date"
              />
            </Field>
          </div>
        )}

        <section className="flex items-end justify-between rounded-2xl border border-line bg-surface p-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted">Total volume · {rangeLabel}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{formatFull(data.totalVolume)} lb</div>
          </div>
          <div className="text-sm text-muted tabular-nums">{data.totalSets.toLocaleString()} sets</div>
        </section>

        {grouped.map(({ category, exercises: exs }) => (
          <ListCard key={category.id} title={category.name}>
            {exs.length === 0 && <div className="px-4 py-3 text-sm text-muted">No exercises.</div>}
            {exs.map((e) => {
              const s = summaries.get(e.id);
              return (
                <ListRow
                  key={e.id}
                  to={`/history/${e.id}`}
                  chevron
                  title={e.name}
                  detail={
                    s
                      ? `PR ${formatWeight(s.prWeight)} · last ${relativeDay(s.lastSession)} · ${s.sessionCount} sessions`
                      : "no history"
                  }
                />
              );
            })}
          </ListCard>
        ))}
      </div>
    </div>
  );
}
