import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookMarked,
  BookOpen,
  Headphones,
  MessageCircle,
  Mic,
  Repeat,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  Target,
  Volume2,
  WifiOff,
} from "lucide-react";
import type { FrenchTestKind } from "@/lib/database.types";
import { Input } from "@/components/ui/Input";
import { ListCard, ListRow } from "@/components/ui/ListRow";
import { IconButton, PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { Sheet } from "@/components/ui/Sheet";
import { useOnline } from "@/lib/online";
import { cn, relativeDay } from "@/lib/utils";
import {
  useFrenchStats,
  useListeningDueCount,
  useMasteredVocab,
  useVocabDueCount,
} from "../hooks";
import RulePicker from "../RulePicker";
import { pct, type KindStats } from "../stats";
import {
  describeRuleSelection,
  encodeRules,
  filterRules,
  KIND_LABELS,
  LISTENING_SIZES,
  LISTENING_SPEEDS,
  LISTENING_WORDS_PER_ROUND,
  MIN_TEST_SIZE,
  parseCountInput,
  STUDY_MODES,
  TEST_SIZE,
  TEST_SIZES,
  type ListeningSpeed,
  type StudyMode,
  type VocabAnswerMode,
  type VocabDirection,
} from "../quiz";
import { clearRun } from "../run";
import { RULE_QUESTIONS } from "../data/rules";
import { VOCAB } from "../data/vocab";
import { CONJ_VERBS } from "../data/conjugations";
import { PRON_QUESTIONS } from "../data/pronunciation";

// Icon + accent colour per kind, shared by the recent-tests list.
const KIND_VISUAL: Record<FrenchTestKind, { Icon: typeof BookOpen; tint: string }> = {
  vocab: { Icon: BookOpen, tint: "bg-accent/15 text-accent" },
  rules: { Icon: ScrollText, tint: "bg-success/15 text-success" },
  conjug: { Icon: Repeat, tint: "bg-warn/15 text-warn" },
  listening: { Icon: Headphones, tint: "bg-accent/15 text-accent" },
  pronun: { Icon: Volume2, tint: "bg-accent/15 text-accent" },
  speak: { Icon: Mic, tint: "bg-warn/15 text-warn" },
};

const DIRECTIONS: { value: VocabDirection; label: string }[] = [
  { value: "fr2en", label: "FR → EN" },
  { value: "en2fr", label: "EN → FR" },
  { value: "mixed", label: "Mixed" },
];

const ANSWER_MODES: { value: VocabAnswerMode; label: string }[] = [
  { value: "choice", label: "Multiple choice" },
  { value: "type", label: "Type answer" },
];

// Option groups inside the settings sheet: equal-width segments, one tap each.
function Options<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs uppercase tracking-wider text-muted">{label}</div>
      <div className="flex gap-2" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn(
              "min-h-[44px] flex-1 rounded-xl border px-2 text-sm font-medium tabular-nums transition",
              value === o.value
                ? "border-accent bg-accent/15 text-accent"
                : "border-line bg-surface text-muted",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function AccuracyPill({ stats }: { stats: KindStats | undefined }) {
  if (!stats || stats.tests === 0) return <Pill>New</Pill>;
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5">
      <Pill tone={stats.accuracy >= 0.9 ? "success" : stats.accuracy >= 0.7 ? "accent" : "warn"}>
        {pct(stats.accuracy)}
      </Pill>
      <span className="text-xs text-muted tabular-nums" title={`${stats.tests} test${stats.tests === 1 ? "" : "s"}`}>
        best {pct(stats.bestAccuracy)}
      </span>
    </span>
  );
}

function KindIcon({ kind }: { kind: FrenchTestKind }) {
  const { Icon, tint } = KIND_VISUAL[kind];
  return (
    <span className={cn("flex h-10 w-10 items-center justify-center rounded-full", tint)}>
      <Icon className="h-5 w-5" />
    </span>
  );
}

export default function FrenchHome() {
  const navigate = useNavigate();
  // Reaching this screen ends any back-to-back run of tests, so the next one
  // starts its running total from zero.
  useEffect(() => {
    clearRun();
  }, []);

  const online = useOnline();
  const stats = useFrenchStats();
  const dueCount = useVocabDueCount();
  const listenDue = useListeningDueCount();
  const mastered = useMasteredVocab();
  const [dir, setDir] = useState<VocabDirection>("mixed");
  const [answerMode, setAnswerMode] = useState<VocabAnswerMode>("choice");
  const [vocabMode, setVocabMode] = useState<StudyMode>("mixed");
  const [count, setCount] = useState<number>(TEST_SIZE);
  // The typed count is held as text so the field can be cleared mid-edit; `count`
  // only moves when what's typed parses to a usable length.
  const [countText, setCountText] = useState<string>(String(TEST_SIZE));
  const [listenCount, setListenCount] = useState<number>(10);
  const [wordsPerRound, setWordsPerRound] = useState<number>(1);
  const [speed, setSpeed] = useState<ListeningSpeed>("normal");
  const [listenMode, setListenMode] = useState<StudyMode>("mixed");
  // The rules the test draws from, by id. Empty = every rule, so the test is never
  // empty just because nothing is ticked.
  const [rules, setRules] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const rulesPool = useMemo(() => filterRules(RULE_QUESTIONS, rules).length, [rules]);
  // A narrow selection can hold fewer questions than the chosen length; the test
  // caps at what's there, so say so rather than promising more.
  const rulesCount = Math.min(count, rulesPool);
  const rulesLabel = describeRuleSelection(rules, RULE_QUESTIONS);
  const rulesQuery = rules.length > 0 ? `&rules=${encodeRules(rules, RULE_QUESTIONS)}` : "";

  function pickCount(n: number) {
    setCount(n);
    setCountText(String(n));
  }

  function typeCount(raw: string) {
    setCountText(raw);
    const parsed = parseCountInput(raw);
    if (parsed !== null) setCount(parsed);
  }

  // Highlights the typed field when the chosen length isn't one of the presets.
  const isCustomCount = !TEST_SIZES.some((n) => n === count);

  // Listening only speaks words already mastered in the written vocab tests.
  const masteredCount = mastered?.length ?? 0;
  const canListen = mastered === undefined || masteredCount > 0;

  const byKind = stats?.byKind;
  const dirLabel = DIRECTIONS.find((d) => d.value === dir)?.label ?? dir;
  const vocabDetail =
    vocabMode === "new"
      ? `New words · ${count} per test`
      : vocabMode === "review" || dueCount
        ? `${dueCount} due for review · ${count} per test`
        : `${count} words from the top ${VOCAB.length.toLocaleString()}`;
  const listenDetail = !canListen
    ? "Master words in vocab tests to unlock listening"
    : wordsPerRound > 1
      ? `Hear a ~${wordsPerRound}-word sentence built from your mastered words · ${listenCount} per test`
      : listenMode === "new"
        ? `New mastered words · ${listenCount} per test`
        : listenMode === "review" || listenDue
          ? `${listenDue} due for review · ${listenCount} per test`
          : `Hear ${listenCount} of ${masteredCount} mastered word${masteredCount === 1 ? "" : "s"}`;
  const settingsSummary = [
    `${count} per test`,
    dirLabel,
    ANSWER_MODES.find((m) => m.value === answerMode)?.label,
    rules.length > 0 ? `Rules: ${rulesLabel}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="pb-24">
      <PageHeader
        title="French"
        subtitle={`${VOCAB.length} words · ${RULE_QUESTIONS.length} rules · ${PRON_QUESTIONS.length} pronunciation · ${CONJ_VERBS.length} verbs`}
        actions={
          <IconButton label="Test settings" onClick={() => setSettingsOpen(true)}>
            <SlidersHorizontal className="h-5 w-5" />
          </IconButton>
        }
      />

      <div className="space-y-5 px-4">
        {!online && (
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <WifiOff className="h-4 w-4" />
            Offline — every test still runs; results sync when you’re back.
          </p>
        )}

        <button
          type="button"
          onClick={() =>
            navigate(`/french/test/vocab?dir=${dir}&ans=${answerMode}&n=${count}&mode=${vocabMode}`)
          }
          className="flex w-full items-center gap-4 rounded-2xl bg-accent px-5 py-4 text-left text-bg shadow-lg shadow-accent/20 transition active:scale-[0.98]"
        >
          <BookOpen className="h-8 w-8 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold uppercase tracking-wider opacity-80">
              Next up
            </span>
            <span className="block text-xl font-bold">Vocab test</span>
            <span className="block text-sm opacity-80">{vocabDetail}</span>
          </span>
          {byKind && byKind.vocab.tests > 0 && (
            <span className="shrink-0 text-right">
              <span className="block text-2xl font-bold tabular-nums">{pct(byKind.vocab.accuracy)}</span>
              <span className="block text-xs opacity-80">accuracy</span>
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-1 text-left text-sm text-muted hover:text-text"
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{settingsSummary}</span>
          <span className="shrink-0 font-medium text-accent">Change</span>
        </button>

        <ListCard title="Tests">
          <ListRow
            lead={<KindIcon kind="rules" />}
            title="Rules test"
            detail={`${rulesCount} grammar question${rulesCount === 1 ? "" : "s"} · ${rulesLabel}`}
            right={<AccuracyPill stats={byKind?.rules} />}
            onClick={() => navigate(`/french/test/rules?n=${count}${rulesQuery}`)}
          />
          <ListRow
            lead={<KindIcon kind="conjug" />}
            title="Conjugation test"
            detail={`${count} prompts · present + near future`}
            right={<AccuracyPill stats={byKind?.conjug} />}
            onClick={() => navigate(`/french/test/conjug?n=${count}`)}
          />
          <ListRow
            lead={<KindIcon kind="listening" />}
            title="Listening test"
            detail={listenDetail}
            right={<AccuracyPill stats={byKind?.listening} />}
            disabled={!canListen}
            onClick={() =>
              navigate(
                `/french/test/listening?n=${listenCount}&words=${wordsPerRound}&speed=${speed}&mode=${listenMode}`,
              )
            }
          />
          <ListRow
            lead={<KindIcon kind="pronun" />}
            title="Pronunciation test"
            detail={`${count} questions · how letters sound`}
            right={<AccuracyPill stats={byKind?.pronun} />}
            onClick={() => navigate(`/french/test/pronun?n=${count}`)}
          />
          <ListRow
            lead={<KindIcon kind="speak" />}
            title="Speaking test"
            detail={`${count} conjugations · say them aloud, self-assessed`}
            right={<AccuracyPill stats={byKind?.speak} />}
            onClick={() => navigate(`/french/test/speak?n=${count}`)}
          />
        </ListCard>

        <ListCard>
          <ListRow
            lead={<BookMarked className="h-6 w-6 text-muted" />}
            title="Review grammar rules"
            detail="Read the reference guide"
            chevron
            onClick={() => navigate("/french/rules")}
          />
          <ListRow
            lead={<MessageCircle className="h-6 w-6 text-accent" />}
            title="Roleplay chat"
            detail={online ? "Practise a conversation in French" : "Needs a connection"}
            chevron
            disabled={!online}
            onClick={() => navigate("/french/chat")}
          />
        </ListCard>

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
          <ListCard title="Recent tests">
            {stats.recent.map((a) => {
              const acc = a.total > 0 ? a.correct / a.total : 0;
              return (
                <ListRow
                  key={a.id}
                  lead={<KindIcon kind={a.kind} />}
                  title={KIND_LABELS[a.kind]}
                  detail={relativeDay(a.started_at.slice(0, 10))}
                  right={
                    <span className="flex items-center gap-1.5">
                      {acc === 1 && <Sparkles className="h-4 w-4 text-accent" />}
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

      <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Test settings" subtitle="Applies to the tests on this screen">
        <div className="space-y-6 px-4 pb-6">
          <section className="space-y-2">
            <Options
              label="Questions per test"
              options={TEST_SIZES.map((n) => ({ value: n, label: String(n) }))}
              value={isCustomCount ? -1 : count}
              onChange={pickCount}
            />
            <label
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2 text-sm transition",
                isCustomCount
                  ? "border-accent bg-accent/15 text-accent"
                  : "border-line bg-surface text-muted",
              )}
            >
              <span className="font-medium">Or enter</span>
              <Input
                type="number"
                inputMode="numeric"
                min={MIN_TEST_SIZE}
                step={1}
                value={countText}
                onChange={(e) => typeCount(e.target.value)}
                onBlur={() => setCountText(String(count))}
                aria-label="Questions per test (custom)"
                className="h-10 w-20 bg-bg px-2 text-center text-sm font-semibold tabular-nums"
              />
              <span>questions</span>
            </label>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Vocab</h3>
            <Options label="Direction" options={DIRECTIONS} value={dir} onChange={setDir} />
            <Options label="Answer type" options={ANSWER_MODES} value={answerMode} onChange={setAnswerMode} />
            <Options label="Word selection" options={STUDY_MODES} value={vocabMode} onChange={setVocabMode} />
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Rules</h3>
            <RulePicker selected={rules} onChange={setRules} />
            {rulesPool < count && (
              <p className="px-1 text-xs text-muted">
                Only {rulesPool} question{rulesPool === 1 ? "" : "s"} in this selection — the test
                runs short.
              </p>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Listening</h3>
            <Options
              label="Rounds per test"
              options={LISTENING_SIZES.map((n) => ({ value: n, label: String(n) }))}
              value={listenCount}
              onChange={setListenCount}
            />
            <Options
              label="Words per round"
              options={LISTENING_WORDS_PER_ROUND.map((n) => ({ value: n, label: String(n) }))}
              value={wordsPerRound}
              onChange={setWordsPerRound}
            />
            {wordsPerRound > 1 ? (
              <p className="px-1 text-xs text-muted">
                {online
                  ? "Sentences are generated from words you’ve mastered, spoken for you to rebuild in order."
                  : "Offline: sentences you’ve heard before are replayed from the cache, or the round is built from your mastered words."}
              </p>
            ) : (
              <Options label="Listening word selection" options={STUDY_MODES} value={listenMode} onChange={setListenMode} />
            )}
            <Options label="Listening speed" options={LISTENING_SPEEDS} value={speed} onChange={setSpeed} />
          </section>
        </div>
      </Sheet>
    </div>
  );
}
