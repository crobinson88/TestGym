import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { ListCard, ListRow } from "@/components/ui/ListRow";
import { StickyActions } from "@/components/ui/StickyActions";
import { syncEngine } from "@/lib/sync";
import { useMetActivities } from "@/lib/hooks";
import { cn } from "@/lib/utils";

const MINUTE_STEPS = [-10, -5, -1, 1, 5, 10];

export function AddCardio() {
  const navigate = useNavigate();
  const activities = useMetActivities("cardio");
  const [activityId, setActivityId] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [distance, setDistance] = useState("");
  const [calories, setCalories] = useState("");
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(false);

  function goBack() {
    if (activityId === null) {
      navigate("/");
      return;
    }
    setActivityId(null);
  }

  const activity = activityId ? activities?.find((a) => a.id === activityId) : null;

  async function save() {
    if (!activityId || minutes <= 0) return;
    setSaving(true);
    try {
      const distNum = distance.trim() === "" ? null : Number(distance);
      const calNum = calories.trim() === "" ? null : Math.round(Number(calories));
      await syncEngine.mutations.addCardioSession({
        activity_id: activityId,
        minutes,
        distance: Number.isFinite(distNum) ? distNum : null,
        calories: calNum != null && Number.isFinite(calNum) && calNum >= 0 ? calNum : null,
      });
      setFlash(true);
      setTimeout(() => navigate("/"), 700);
    } finally {
      setSaving(false);
    }
  }

  const metMinutes = activity ? Math.round(activity.met_value * minutes) : 0;

  return (
    <div className="relative pb-40">
      <PageHeader
        onBack={goBack}
        title={activity ? activity.name : "Log cardio"}
        subtitle={activity ? `${activity.met_value} MET` : "Pick an activity"}
      />

      <div className="px-4">
        {activities === undefined && <div className="py-12 text-center text-muted">Loading...</div>}

        {activities && activityId === null && (
          <ListCard>
            {activities.map((a) => (
              <ListRow
                key={a.id}
                title={a.name}
                right={<span className="text-sm tabular-nums text-muted">{a.met_value} MET</span>}
                chevron
                onClick={() => setActivityId(a.id)}
              />
            ))}
            {activities.length === 0 && <div className="py-12 text-center text-muted">No cardio activities seeded.</div>}
          </ListCard>
        )}

        {activity && (
          <div className="space-y-6 pt-2">
            <div>
              <Display label="Minutes" value={String(minutes)} />
              <StepRow steps={MINUTE_STEPS} onTap={(delta) => setMinutes((m) => Math.max(0, m + delta))} />
              {minutes <= 0 && <p className="mt-2 text-center text-sm text-warn">Add at least a minute to save.</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-2">
                <span className="text-sm font-medium">Distance</span>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={distance}
                  onChange={(e) => setDistance(e.target.value)}
                  placeholder="Optional, e.g. 3.2"
                  disabled={saving}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm font-medium">Calories burned</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                  placeholder="Optional, e.g. 320"
                  disabled={saving}
                />
              </label>
            </div>
            <p className="-mt-3 text-sm text-muted">
              Calories feed your food diary. Leave blank and they're estimated from MET-minutes.
            </p>
          </div>
        )}
      </div>

      {activity && (
        <StickyActions
          summary={
            <>
              <span>{minutes} min · {metMinutes} MET-min</span>
              {calories.trim() && <span>{calories} kcal</span>}
            </>
          }
        >
          <Button onClick={save} size="lg" className="w-full" disabled={saving || minutes <= 0}>
            {saving ? (
              "Saving..."
            ) : (
              <>
                <Check className="mr-2 h-5 w-5" />
                Save cardio
              </>
            )}
          </Button>
        </StickyActions>
      )}

      {flash && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-4 z-30 -translate-x-1/2 rounded-full bg-success px-4 py-2 text-sm font-medium text-bg shadow-lg"
        >
          Saved ✓
        </div>
      )}
    </div>
  );
}

function Display({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-6xl font-bold tabular-nums">{value}</div>
    </div>
  );
}

function StepRow({
  steps,
  onTap,
}: {
  steps: readonly number[];
  onTap: (delta: number) => void;
}) {
  return (
    <div className="mt-3 flex justify-center gap-2">
      {steps.map((delta) => {
        const positive = delta > 0;
        return (
          <button
            key={delta}
            onClick={() => onTap(delta)}
            className={cn(
              "flex h-14 min-w-tap flex-1 items-center justify-center gap-1 rounded-xl border border-line bg-surface text-base font-semibold transition active:scale-[0.96]",
              positive ? "text-success" : "text-warn",
            )}
            aria-label={`${positive ? "Add" : "Subtract"} ${Math.abs(delta)}`}
          >
            {positive ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
            {Math.abs(delta)}
          </button>
        );
      })}
    </div>
  );
}
