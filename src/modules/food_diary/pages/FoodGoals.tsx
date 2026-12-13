import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Flame, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
import { Field } from "@/components/ui/Field";
import { cn } from "@/lib/utils";
import { syncEngine } from "@/lib/sync";
import type { BodySex } from "@/lib/database.types";
import { useFoodGoals } from "../hooks";
import { baselineBurn, cmToFtIn, effectiveBaseline, ftInToCm, lbToKg, mifflinBmr } from "../compute";

// Base (non-exercise) activity multipliers. Logged gym cardio is added on top,
// so default to sedentary to avoid double-counting.
const ACTIVITY_LEVELS = [
  { value: 1.2, label: "Sedentary", hint: "desk job, little walking" },
  { value: 1.375, label: "Light", hint: "on your feet some" },
  { value: 1.55, label: "Moderate", hint: "active job / lots of walking" },
  { value: 1.725, label: "Very active", hint: "physical job" },
] as const;

export default function FoodGoals() {
  const navigate = useNavigate();
  const goals = useFoodGoals();

  const [calorieGoal, setCalorieGoal] = useState("");
  const [proteinGoal, setProteinGoal] = useState("");
  const [sex, setSex] = useState<BodySex>("male");
  const [age, setAge] = useState("38");
  const [heightFt, setHeightFt] = useState("");
  const [heightIn, setHeightIn] = useState("");
  const [weightLb, setWeightLb] = useState("197");
  const [activity, setActivity] = useState<number>(1.2);
  const [baselineOverride, setBaselineOverride] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (goals === undefined || hydrated) return;
    if (goals) {
      setCalorieGoal(String(goals.calorie_goal));
      setProteinGoal(String(goals.protein_goal));
      setSex(goals.sex);
      setAge(goals.age != null ? String(goals.age) : "");
      setWeightLb(goals.weight_lb != null ? String(goals.weight_lb) : "");
      setActivity(goals.activity_factor);
      setBaselineOverride(goals.baseline_kcal != null ? String(goals.baseline_kcal) : "");
      if (goals.height_cm != null) {
        const { feet, inches } = cmToFtIn(goals.height_cm);
        setHeightFt(String(feet));
        setHeightIn(String(inches));
      }
    }
    setHydrated(true);
  }, [goals, hydrated]);

  const calorieNum = Number(calorieGoal);
  const proteinNum = Number(proteinGoal);
  const ageNum = age.trim() ? Number(age) : null;
  const weightNum = weightLb.trim() ? Number(weightLb) : null;
  const ftNum = heightFt.trim() ? Number(heightFt) : null;
  const inNum = heightIn.trim() ? Number(heightIn) : 0;
  const heightCm =
    ftNum != null && Number.isFinite(ftNum) ? ftInToCm(ftNum, Number.isFinite(inNum) ? inNum : 0) : null;
  const weightKg = weightNum != null && weightNum > 0 ? lbToKg(weightNum) : null;

  const bmr = mifflinBmr({ sex, age: ageNum, heightCm, weightKg });
  const estimate = baselineBurn(bmr, activity);
  const overrideNum = baselineOverride.trim() ? Number(baselineOverride) : null;
  const overrideValid = overrideNum == null || (Number.isFinite(overrideNum) && overrideNum >= 0);
  const baseline = effectiveBaseline(overrideValid ? overrideNum : null, estimate);

  const goalsValid =
    calorieGoal.trim().length > 0 &&
    proteinGoal.trim().length > 0 &&
    Number.isFinite(calorieNum) &&
    calorieNum >= 0 &&
    Number.isFinite(proteinNum) &&
    proteinNum >= 0 &&
    overrideValid;

  const [attempted, setAttempted] = useState(false);
  const calorieError =
    attempted && !(calorieGoal.trim() && Number.isFinite(calorieNum) && calorieNum >= 0) ? "Set a daily calorie goal, e.g. 2200." : null;
  const proteinError =
    attempted && !(proteinGoal.trim() && Number.isFinite(proteinNum) && proteinNum >= 0) ? "Set a daily protein goal in grams." : null;

  async function save() {
    if (saving) return;
    if (!goalsValid) {
      setAttempted(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await syncEngine.mutations.setFoodGoals({
        calorie_goal: calorieNum,
        protein_goal: proteinNum,
        sex,
        age: ageNum,
        height_cm: heightCm,
        weight_lb: weightNum,
        activity_factor: activity,
        baseline_kcal: overrideNum,
      });
      navigate("/food");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pb-44">
      <PageHeader back="/food" title="Goals & balance" />

      <div className="space-y-6 px-4 pt-2">
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Daily goals</h2>
          <Field label="Calorie goal (kcal)" error={calorieError}>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={calorieGoal}
              onChange={(e) => setCalorieGoal(e.target.value)}
              placeholder="e.g. 2200"
            />
          </Field>
          <Field label="Protein goal (g)" error={proteinError}>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={proteinGoal}
              onChange={(e) => setProteinGoal(e.target.value)}
              placeholder="e.g. 150"
            />
          </Field>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Body profile</h2>
          <p className="-mt-2 text-sm text-muted">
            Used to estimate your baseline burn. Logged gym cardio is added on top.
          </p>

          <Field label="Sex" as="div">
            <div className="grid grid-cols-2 gap-2">
              {(["male", "female"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSex(s)}
                  aria-pressed={sex === s}
                  className={cn(
                    "h-12 rounded-xl border text-base capitalize transition",
                    sex === s
                      ? "border-accent bg-accent/15 text-text"
                      : "border-line text-muted hover:bg-surface2",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Age">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="38"
              />
            </Field>
            <Field label="Weight (lb)">
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                value={weightLb}
                onChange={(e) => setWeightLb(e.target.value)}
                placeholder="197"
              />
            </Field>
          </div>

          <Field label="Height" as="div">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={heightFt}
                  onChange={(e) => setHeightFt(e.target.value)}
                  placeholder="5"
                  aria-label="Height feet"
                />
                <span className="text-sm text-muted">ft</span>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={11}
                  value={heightIn}
                  onChange={(e) => setHeightIn(e.target.value)}
                  placeholder="10"
                  aria-label="Height inches"
                />
                <span className="text-sm text-muted">in</span>
              </div>
            </div>
          </Field>

          <Field label="Base activity" as="div">
            <div className="grid grid-cols-2 gap-2">
              {ACTIVITY_LEVELS.map((lvl) => (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => setActivity(lvl.value)}
                  aria-pressed={activity === lvl.value}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-left transition",
                    activity === lvl.value
                      ? "border-accent bg-accent/15"
                      : "border-line hover:bg-surface2",
                  )}
                >
                  <div className="text-sm font-medium text-text">{lvl.label}</div>
                  <div className="text-xs text-muted">{lvl.hint}</div>
                </button>
              ))}
            </div>
          </Field>

          <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center gap-3">
              <Flame className="h-6 w-6 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-muted">Baseline daily burn</div>
                {baseline != null ? (
                  <div className="text-xl font-bold tabular-nums text-text">
                    {baseline} <span className="text-sm font-normal text-muted">kcal/day</span>
                  </div>
                ) : (
                  <div className="text-sm text-muted">
                    Add age, height and weight to estimate, or type your own below.
                  </div>
                )}
              </div>
            </div>
            <label className="block space-y-2">
              <span className="text-sm font-medium">Your own number (kcal/day)</span>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={baselineOverride}
                  onChange={(e) => setBaselineOverride(e.target.value)}
                  placeholder={estimate != null ? String(estimate) : "e.g. 2200"}
                  aria-invalid={!overrideValid}
                />
                {baselineOverride.trim() && (
                  <button
                    type="button"
                    onClick={() => setBaselineOverride("")}
                    className="flex h-12 shrink-0 items-center gap-1.5 rounded-xl border border-line px-3 text-sm text-muted transition hover:bg-surface2"
                  >
                    <RotateCcw className="h-4 w-4" /> Use estimate
                  </button>
                )}
              </div>
              <span className={cn("block text-sm", overrideValid ? "text-muted" : "text-warn")}>
                {!overrideValid
                  ? "Enter a number of calories, or clear it to use the estimate."
                  : overrideNum != null
                  ? estimate != null
                    ? `Overriding the ${estimate} kcal estimate.`
                    : "Used as your baseline burn."
                  : "Leave blank to use the estimate from your body profile."}
              </span>
            </label>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
            {error}
          </div>
        )}
      </div>

      <StickyActions
        summary={
          baseline != null ? (
            <>
              <span>Baseline burn</span>
              <span className="font-semibold tabular-nums text-text">{baseline} kcal/day</span>
            </>
          ) : undefined
        }
      >
        <Button onClick={save} size="lg" className="w-full" disabled={saving}>
          {saving ? (
            "Saving…"
          ) : (
            <>
              <Check className="mr-2 h-5 w-5" /> Save goals
            </>
          )}
        </Button>
      </StickyActions>
    </div>
  );
}
