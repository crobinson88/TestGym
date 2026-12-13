import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, HardHat, Sparkles, Target } from "lucide-react";
import { ListCard, ListRow } from "@/components/ui/ListRow";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { cn, relativeDay } from "@/lib/utils";
import { useHicStats } from "../hooks";
import { pct } from "../stats";
import { PASS_RATE, TEST_SIZE, TEST_SIZES, passed } from "../quiz";
import { SECTIONS, sectionLabel, topicLabel } from "../data/sections";
import { HIC_QUESTIONS } from "../data/questions";

const PASS_PCT = Math.round(PASS_RATE * 100);

function accuracyTone(acc: number) {
  return acc >= PASS_RATE ? "success" : "warn";
}

export default function HicHome() {
  const navigate = useNavigate();
  const stats = useHicStats();
  const [count, setCount] = useState<number>(TEST_SIZE);
  const tested = stats !== undefined && stats.totalTests > 0;

  return (
    <div className="pb-24">
      <PageHeader title="HIC Exam" subtitle={`${HIC_QUESTIONS.length} questions · NYC Home Improvement Contractor licence · pass at ${PASS_PCT}%`} />

      <div className="space-y-5 px-4">
        <section className="space-y-3">
          <button
            type="button"
            onClick={() => navigate(`/hic/test/all?n=${count}`)}
            className="flex w-full items-center gap-4 rounded-2xl bg-accent px-5 py-4 text-left text-bg shadow-lg shadow-accent/20 transition active:scale-[0.98]"
          >
            <HardHat className="h-8 w-8 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold uppercase tracking-wider opacity-80">Next up</span>
              <span className="block text-xl font-bold">Full practice exam</span>
              <span className="block text-sm opacity-80">{count} questions across every section</span>
            </span>
            {tested && (
              <span className="shrink-0 text-right">
                <span className="block text-2xl font-bold tabular-nums">{pct(stats.bestAccuracy)}</span>
                <span className="block text-xs opacity-80">best</span>
              </span>
            )}
          </button>

          <div className="flex items-center gap-3">
            <span className="shrink-0 text-sm text-muted">Questions</span>
            <div className="flex flex-1 gap-2" role="group" aria-label="Questions per exam">
              {TEST_SIZES.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCount(n)}
                  aria-pressed={count === n}
                  className={cn(
                    "min-h-[44px] flex-1 rounded-xl border px-2 text-sm font-semibold tabular-nums transition",
                    count === n ? "border-accent bg-accent/15 text-accent" : "border-line bg-surface text-muted",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </section>

        {stats && (
          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="text-xs uppercase tracking-wider text-muted">Overall accuracy</div>
              {tested ? (
                <>
                  <div className="mt-1 text-3xl font-bold tabular-nums">{pct(stats.accuracy)}</div>
                  <div className="mt-1 text-xs text-muted">
                    {stats.totalTests} exam{stats.totalTests === 1 ? "" : "s"} · best {pct(stats.bestAccuracy)}
                  </div>
                </>
              ) : (
                <div className="mt-2 text-sm text-muted">No exams yet</div>
              )}
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="text-xs uppercase tracking-wider text-muted">Exams passed</div>
              <div className="mt-1 text-3xl font-bold tabular-nums">
                {stats.passes}
                <span className="text-lg text-muted">/{stats.totalTests}</span>
              </div>
              <div className="mt-1 text-xs text-muted">pass mark {PASS_PCT}%</div>
            </div>
          </section>
        )}

        <ListCard title="Practice by section">
          {SECTIONS.map((s) => {
            const sect = stats?.bySection[s.key];
            return (
              <ListRow
                key={s.key}
                title={s.label}
                detail={s.blurb}
                chevron
                right={
                  sect && sect.questions > 0 ? (
                    <Pill tone={accuracyTone(sect.accuracy)}>{pct(sect.accuracy)}</Pill>
                  ) : undefined
                }
                onClick={() => navigate(`/hic/test/${s.key}?n=${count}`)}
              />
            );
          })}
        </ListCard>

        {stats && stats.weakTopics.length > 0 && (
          <ListCard title="Weakest topics">
            {stats.weakTopics.map((t) => (
              <div key={t.topic} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0 truncate text-sm">{topicLabel(t.topic)}</span>
                <span className="shrink-0 text-xs font-medium tabular-nums text-muted">
                  {pct(t.accuracy)} · {t.correct}/{t.questions}
                </span>
              </div>
            ))}
          </ListCard>
        )}

        {stats && stats.missed.length > 0 && (
          <ListCard
            title={
              <span className="flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5" /> Most missed
              </span>
            }
          >
            {stats.missed.map((m) => (
              <div key={m.questionId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0 truncate text-sm">{m.prompt}</span>
                <span className="shrink-0 text-xs font-medium text-warn">
                  {m.wrong}/{m.seen} wrong
                </span>
              </div>
            ))}
          </ListCard>
        )}

        {stats && stats.recent.length > 0 && (
          <ListCard title="Recent exams">
            {stats.recent.map((a) => {
              const ok = passed(a.correct, a.total);
              return (
                <ListRow
                  key={a.id}
                  lead={
                    <span
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full",
                        ok ? "bg-success/15 text-success" : "bg-warn/15 text-warn",
                      )}
                    >
                      {ok ? <CheckCircle2 className="h-5 w-5" /> : <HardHat className="h-5 w-5" />}
                    </span>
                  }
                  title={sectionLabel(a.section)}
                  detail={`${relativeDay(a.started_at.slice(0, 10))} · ${ok ? "passed" : "not passed"}`}
                  right={
                    <span className="flex items-center gap-1.5">
                      {a.correct === a.total && <Sparkles className="h-4 w-4 text-accent" />}
                      <span className="text-sm font-semibold tabular-nums">
                        {a.correct}/{a.total}
                      </span>
                    </span>
                  }
                />
              );
            })}
          </ListCard>
        )}
      </div>
    </div>
  );
}
