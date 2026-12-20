import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  Loader2,
  Plus,
  ScanText,
  SkipForward,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth";
import { useOnline } from "@/lib/online";
import { cn, prettyDate } from "@/lib/utils";
import { googleCalendarDayUrl, minuteOfDay, prettyMinutes, type ScheduledEvent } from "../calendar";
import { createCalendarEvents } from "../calendarApi";
import { useCategories } from "../categories";
import type { ComposerErrors } from "../composer";
import { loadQuickAddCategory, resolveQuickAddCategory } from "../composer";
import { MAX_PRIORITY_RANK, usedRanks } from "../priority";
import { QUADRANTS, QUADRANT_BY_KEY } from "../quadrant";
import { createItem, setPriorityRank } from "../repo";
import type { LocalTdlItem } from "../types";
import {
  PHOTO_TASKS_CATEGORY_STORAGE_KEY,
  PHOTO_TIME_PRESETS,
  acceptGuesses,
  describePhotoReview,
  normaliseDrafts,
  photoMinutesLabel,
  photoPlanCandidates,
  summarisePhotoReview,
  takenPhotoRanks,
  validatePhotoDraft,
  type PhotoAction,
  type PhotoRuling,
  type PhotoTaskDraft,
} from "../photoTasks";
import { readTodoPhoto } from "../photoTasksApi";
import { PhotoPlanStep } from "./PhotoPlanStep";
import type { RenderTrigger } from "./toolTrigger";

type Stage = "pick" | "reading" | "found" | "review" | "plan" | "done";

const NO_ERRORS: ComposerErrors = { title: false, estimate: false, quadrant: false, section: false };
const RANKS = Array.from({ length: MAX_PRIORITY_RANK }, (_, i) => i + 1);

const QUADRANT_TONE: Record<string, string> = {
  do_first: "text-danger",
  schedule: "text-accent",
  delegate: "text-warn",
  eliminate: "text-muted",
};

interface DoneSummary {
  added: number;
  booked: ScheduledEvent[];
  notBooked: string[];
  // Events still to book after a failed calendar call, for "Try again".
  pending: ScheduledEvent[];
  bookingError: string | null;
  planned: boolean;
}

function loadCategory(): string | null {
  try {
    return localStorage.getItem(PHOTO_TASKS_CATEGORY_STORAGE_KEY) ?? loadQuickAddCategory();
  } catch {
    // ignore unavailable storage — fall back to the initial default
    return null;
  }
}

function rememberCategory(key: string) {
  try {
    localStorage.setItem(PHOTO_TASKS_CATEGORY_STORAGE_KEY, key);
  } catch {
    // ignore storage failures — the pick still holds for the session
  }
}

function eventDescription(e: ScheduledEvent): string {
  return `${e.sourceLabel} · from a photo on the to-do list`;
}

function Steps({ stage }: { stage: Stage }) {
  const at = stage === "pick" || stage === "reading" ? 0 : stage === "found" || stage === "review" ? 1 : 2;
  const labels = ["Photo", "Answer", "Plan the day"];
  return (
    <ol className="mt-2 grid grid-cols-3 gap-1.5" aria-label="Steps">
      {labels.map((label, i) => (
        <li key={label} className="flex flex-col gap-1" aria-current={i === at ? "step" : undefined}>
          <span className={cn("h-[3px] rounded-full", i <= at ? "bg-accent" : "bg-line")} />
          <span className={cn("text-[11px]", i === at ? "font-semibold text-text" : "text-muted")}>
            {i + 1} {label}
          </span>
        </li>
      ))}
    </ol>
  );
}

function GuessMark() {
  return <Sparkles className="ml-1 inline h-3 w-3 text-accent" aria-label="Claude's guess" />;
}

// Photograph a to-do list and turn it into time-blocked tasks: Claude drafts
// one task per item, each card asks its category, how long it'll take and how
// important it is (quadrant + optional P1–P10 slot), then the added tasks are
// laid onto the day around existing calendar events. Nothing is written until
// the plan is confirmed: the tasks go through the normal offline-first path and
// the blocks are booked on Google Calendar.
export function PhotoTasksButton({
  snapshot_date,
  items = [],
  renderTrigger,
}: {
  renderTrigger?: RenderTrigger;
  snapshot_date: string;
  items?: LocalTdlItem[];
}) {
  const { session } = useAuth();
  const online = useOnline();
  const categories = useCategories();
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const libraryRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("pick");
  const [hint, setHint] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoExpanded, setPhotoExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readNote, setReadNote] = useState<string | null>(null);
  const [queue, setQueue] = useState<PhotoTaskDraft[]>([]);
  const [index, setIndex] = useState(0);
  const [rulings, setRulings] = useState<PhotoRuling[]>([]);
  // The draft on screen, as edited so far.
  const [edit, setEdit] = useState<PhotoTaskDraft | null>(null);
  const [errors, setErrors] = useState<ComposerErrors>(NO_ERRORS);
  const [otherTime, setOtherTime] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<DoneSummary | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const finished = stage === "review" && index >= queue.length;
  const tally = summarisePhotoReview(rulings);
  const category = edit ? categories.find((c) => c.key === edit.section) : undefined;
  // What Claude read for the card on screen, so its answers can be marked.
  const guess = queue[index];
  const dayRanks = useMemo(() => usedRanks(items), [items]);
  const taken = useMemo(() => takenPhotoRanks(dayRanks, rulings), [dayRanks, rulings]);
  const candidates = useMemo(
    () => photoPlanCandidates(rulings, categories, snapshot_date),
    [rulings, categories, snapshot_date],
  );

  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );

  function showCard(draft: PhotoTaskDraft | null) {
    setEdit(draft);
    setErrors(NO_ERRORS);
    setOtherTime(
      !!draft && draft.estimate !== "" && !PHOTO_TIME_PRESETS.some((m) => String(m) === draft.estimate),
    );
  }

  function reset() {
    setStage("pick");
    setError(null);
    setReadNote(null);
    setQueue([]);
    setIndex(0);
    setRulings([]);
    showCard(null);
    setPhotoUrl(null);
    setPhotoExpanded(false);
    setDone(null);
  }

  function start() {
    reset();
    setHint("");
    setNote(null);
    setOpen(true);
  }

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !session) return;
    setPhotoUrl(URL.createObjectURL(file));
    setStage("reading");
    setError(null);
    setReadNote(null);
    try {
      const result = await readTodoPhoto(file, session.access_token, {
        categories: categories.map((c) => ({ key: c.key, label: c.label })),
        today: snapshot_date,
        note: hint,
      });
      const fallback = resolveQuickAddCategory(loadCategory(), categories);
      const drafts = normaliseDrafts(result.tasks, categories, fallback);
      setQueue(drafts);
      setIndex(0);
      setRulings([]);
      showCard(drafts[0] ?? null);
      setReadNote(drafts.length === 0 ? result.error ?? "No tasks found on that photo." : null);
      setStage(drafts.length === 0 ? "review" : "found");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the photo");
      setStage("pick");
    }
  }

  function acceptAllGuesses() {
    const next = acceptGuesses(queue, categories, snapshot_date);
    setQueue(next.queue);
    setRulings(next.rulings);
    setIndex(next.rulings.length);
    showCard(next.queue[next.rulings.length] ?? null);
    // Anything Claude couldn't answer (or crossed out) is still asked about.
    const remaining = next.queue.length - next.rulings.length;
    const liveLeft = next.queue.slice(next.rulings.length).some((d) => !d.crossedOut);
    setStage(next.rulings.length > 0 && (remaining === 0 || !liveLeft) ? "plan" : "review");
  }

  function patch(p: Partial<PhotoTaskDraft>) {
    setEdit((cur) => (cur ? { ...cur, ...p } : cur));
  }

  function rule(action: PhotoAction) {
    if (!edit || saving) return;
    if (action === "add") {
      const v = validatePhotoDraft(edit, categories, snapshot_date);
      if (!v.ok) {
        setErrors(v.errors);
        return;
      }
      rememberCategory(edit.section);
    }
    setRulings((prev) => [...prev, { draft: edit, action }]);
    const next = index + 1;
    setIndex(next);
    showCard(queue[next] ?? null);
  }

  function undo() {
    if (rulings.length === 0 || saving) return;
    const last = rulings[rulings.length - 1];
    setRulings((prev) => prev.slice(0, -1));
    setIndex(rulings.length - 1);
    // Back onto the card as it was ruled, edits and all.
    showCard(last.draft);
    setStage("review");
  }

  // A full failure can be retried as-is; a partial one can't (the server
  // doesn't say which blocks landed, so a retry would double-book), so that
  // one just says to check the calendar.
  async function bookEvents(
    events: ScheduledEvent[],
  ): Promise<{ booked: ScheduledEvent[]; error: string | null; retryable: boolean }> {
    if (!session || events.length === 0) return { booked: [], error: null, retryable: false };
    try {
      const r = await createCalendarEvents(
        session.access_token,
        events.map((e) => ({
          title: e.title,
          description: eventDescription(e),
          startDateTime: e.startDateTime,
          endDateTime: e.endDateTime,
        })),
      );
      if (r.failed === 0) return { booked: events, error: null, retryable: false };
      const why = r.error ? `: ${r.error}` : "";
      if (r.created === 0) return { booked: [], error: `none were booked${why}`, retryable: true };
      return {
        booked: [],
        error: `${r.failed} of ${events.length} failed${why} — check Google Calendar for the rest`,
        retryable: false,
      };
    } catch (err) {
      return { booked: [], error: err instanceof Error ? err.message : "Booking failed", retryable: true };
    }
  }

  // The only write: create the added tasks (ranking any that took a slot), then
  // book the planned blocks. The tasks land even if the calendar call fails —
  // the done screen says so and offers another go at the booking.
  async function confirm(events: ScheduledEvent[] | null) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      let added = 0;
      for (const r of rulings) {
        if (r.action !== "add") continue;
        const v = validatePhotoDraft(r.draft, categories, snapshot_date);
        if (!v.ok) continue;
        const item = await createItem(v.input);
        if (v.rank != null) await setPriorityRank(item.id, v.rank);
        added++;
      }
      const planned = events != null;
      const toBook = events ?? [];
      const placed = new Set(toBook.map((e) => e.id));
      const notBooked = planned ? candidates.filter((c) => !placed.has(c.id)).map((c) => c.title) : [];
      const result = await bookEvents(toBook);
      setDone({
        added,
        booked: result.booked,
        notBooked,
        pending: result.retryable ? toBook : [],
        bookingError: result.error,
        planned,
      });
      setStage("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the tasks");
    } finally {
      setSaving(false);
    }
  }

  async function retryBooking() {
    if (!done || saving) return;
    setSaving(true);
    const result = await bookEvents(done.pending);
    setDone({
      ...done,
      booked: result.booked,
      pending: result.retryable ? done.pending : [],
      bookingError: result.error,
    });
    setSaving(false);
  }

  function finish() {
    if (done) {
      const booked = done.booked.length;
      setNote(
        `${done.added} task${done.added === 1 ? "" : "s"} added` +
          (booked > 0 ? ` · ${booked} block${booked === 1 ? "" : "s"} booked` : ""),
      );
    }
    setOpen(false);
    reset();
  }

  function close() {
    if (saving) return;
    if (stage === "done") {
      finish();
      return;
    }
    setOpen(false);
    setNote(
      rulings.length > 0
        ? `Closed without saving — ${rulings.length} decision${rulings.length === 1 ? "" : "s"} discarded`
        : null,
    );
    reset();
  }

  const showProgress = stage === "review" && queue.length > 0;
  const title = stage === "plan" || stage === "done" ? "Plan the day" : "Tasks from photo";
  const chip = (selected: boolean, invalid = false) =>
    cn(
      "min-h-[44px] rounded-lg border px-3 text-sm transition",
      selected ? "border-2 border-accent bg-accent/15 font-semibold text-text" : "border-line text-muted hover:bg-surface2",
      invalid && !selected && "border-danger/60",
    );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {renderTrigger ? (
          renderTrigger({ onClick: start, label: "Tasks from photo", disabled: !session })
        ) : (
          <Button variant="secondary" size="sm" onClick={start} disabled={!session}>
          <Camera className="mr-1 h-4 w-4" />
          Tasks from photo
        </Button>
        )}
        {note && (
          <span className={note.startsWith("Closed") ? "text-xs text-warn" : "text-xs text-success"}>
            {note}
          </span>
        )}
      </div>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        data-testid="photo-tasks-camera"
        onChange={(e) => void onPhoto(e)}
      />
      <input
        ref={libraryRef}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="photo-tasks-library"
        onChange={(e) => void onPhoto(e)}
      />

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Tasks from photo"
            onClick={close}
          >
            <div
              className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-2xl border border-line bg-surface sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <header className="border-b border-line px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <ScanText className="h-5 w-5 shrink-0 text-accent" />
                    <h2 className="truncate text-base font-semibold">{title}</h2>
                    {showProgress && (
                      <span className="shrink-0 text-xs tabular-nums text-muted">
                        {finished ? `${queue.length} of ${queue.length}` : `${index + 1} of ${queue.length}`}
                      </span>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={close}
                    disabled={saving}
                    aria-label="Close"
                    className="h-9 w-9 shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                {showProgress ? (
                  <div
                    className="mt-2 h-1 overflow-hidden rounded-full bg-surface2"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={queue.length}
                    aria-valuenow={Math.min(index, queue.length)}
                  >
                    <div
                      className="h-full bg-accent transition-all"
                      style={{ width: `${(Math.min(index, queue.length) / queue.length) * 100}%` }}
                    />
                  </div>
                ) : (
                  stage !== "done" && <Steps stage={stage} />
                )}
              </header>

              {stage === "plan" && session ? (
                <PhotoPlanStep
                  snapshot_date={snapshot_date}
                  token={session.access_token}
                  online={online}
                  candidates={candidates}
                  saving={saving}
                  error={error}
                  onBack={() => {
                    setError(null);
                    setStage("review");
                  }}
                  onConfirm={(events) => void confirm(events)}
                />
              ) : (
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                  {error && (
                    <p className="mb-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                      {error}
                    </p>
                  )}

                  {photoUrl && (stage === "reading" || stage === "review") && (
                    <button
                      type="button"
                      onClick={() => setPhotoExpanded((v) => !v)}
                      className="mb-3 block w-full overflow-hidden rounded-xl border border-line bg-surface2"
                      aria-label={photoExpanded ? "Shrink photo" : "Enlarge photo"}
                    >
                      <img
                        src={photoUrl}
                        alt="Your to-do list"
                        className={cn("w-full object-contain", photoExpanded ? "max-h-[60vh]" : "max-h-28 object-cover")}
                      />
                    </button>
                  )}

                  {stage === "pick" && (
                    <div className="space-y-4">
                      <p className="text-sm text-muted">
                        Snap your paper list. Claude reads each line, asks you three quick things per
                        task — category, how long, how important — then lays them out on your calendar
                        for {prettyDate(snapshot_date)} so you can see where they fit. Nothing is saved
                        until you confirm the plan.
                      </p>
                      <label className="block text-xs uppercase tracking-wider text-muted">
                        Anything to know? (optional)
                        <Input
                          value={hint}
                          onChange={(e) => setHint(e.target.value)}
                          className="mt-1"
                          placeholder="e.g. everything here is for the Ocean Rd job"
                        />
                      </label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Button size="lg" className="h-14" onClick={() => cameraRef.current?.click()}>
                          <Camera className="mr-2 h-5 w-5" />
                          Take photo
                        </Button>
                        <Button
                          variant="secondary"
                          size="lg"
                          className="h-14"
                          onClick={() => libraryRef.current?.click()}
                        >
                          <ImagePlus className="mr-2 h-5 w-5" />
                          Choose photo
                        </Button>
                      </div>
                    </div>
                  )}

                  {stage === "reading" && (
                    <div className="py-8 text-center">
                      <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted" />
                      <p className="mt-3 text-sm text-muted">Reading your list…</p>
                    </div>
                  )}

                  {stage === "found" && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        {photoUrl && (
                          <img
                            src={photoUrl}
                            alt="Your to-do list"
                            className="h-16 w-16 shrink-0 rounded-lg border border-line object-cover"
                          />
                        )}
                        <div>
                          <p className="text-base font-bold">
                            Found {queue.length} task{queue.length === 1 ? "" : "s"}
                          </p>
                          <p className="text-sm text-muted">
                            Claude has guessed each answer. Check them one by one, or take the guesses
                            as they are.
                          </p>
                        </div>
                      </div>
                      <ul className="overflow-hidden rounded-xl border border-line">
                        {queue.map((d) => {
                          const cat = categories.find((c) => c.key === d.section)?.label ?? d.section;
                          const mins = Number(d.estimate);
                          return (
                            <li key={d.key} className="space-y-1 border-b border-line px-3 py-2 last:border-b-0">
                              <div className="flex justify-between gap-2 text-sm font-medium">
                                <span className={cn(d.crossedOut && "text-muted line-through")}>{d.title}</span>
                                {d.crossedOut && <span className="shrink-0 text-[11px] text-muted">Crossed out</span>}
                              </div>
                              <div className="flex flex-wrap gap-1.5 text-[11px]">
                                <span className="rounded-full bg-surface2 px-2 py-0.5 text-text/80">{cat}</span>
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5",
                                    mins > 0 ? "bg-surface2 text-text/80" : "bg-warn/15 text-warn",
                                  )}
                                >
                                  {mins > 0 ? photoMinutesLabel(mins) : "Time?"}
                                </span>
                                <span
                                  className={cn(
                                    "rounded-full bg-surface2 px-2 py-0.5",
                                    d.quadrant ? QUADRANT_TONE[d.quadrant] : "bg-warn/15 text-warn",
                                  )}
                                >
                                  {d.quadrant ? QUADRANT_BY_KEY[d.quadrant].label : "Priority?"}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      <div className="space-y-2 pt-1">
                        <Button size="lg" className="h-12 w-full" onClick={() => setStage("review")}>
                          Go through them · {queue.length} quick card{queue.length === 1 ? "" : "s"}
                        </Button>
                        <Button variant="secondary" className="h-11 w-full" onClick={acceptAllGuesses}>
                          Use Claude's guesses → plan the day
                        </Button>
                      </div>
                    </div>
                  )}

                  {stage === "review" && queue.length === 0 && (
                    <div className="py-6 text-center">
                      <p className="text-base font-semibold">No tasks found</p>
                      {readNote && <p className="mt-1 text-sm text-muted">{readNote}</p>}
                      <Button variant="secondary" className="mt-4" onClick={reset}>
                        Try another photo
                      </Button>
                    </div>
                  )}

                  {finished && queue.length > 0 && (
                    <div className="py-6 text-center">
                      <Check className="mx-auto h-10 w-10 text-success" />
                      <p className="mt-3 text-base font-semibold">All {queue.length} reviewed</p>
                      <p className="mt-1 text-sm text-muted">{describePhotoReview(rulings)}</p>
                      {tally.added > 0 && (
                        <Button size="lg" className="mt-4 h-12" onClick={() => setStage("plan")}>
                          Plan the day
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  )}

                  {stage === "review" && !finished && edit && (
                    <>
                      <div className="rounded-xl border border-line bg-surface2 p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] uppercase tracking-wider text-muted">On the page</span>
                          {edit.crossedOut && (
                            <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-semibold text-warn">
                              Crossed out — maybe done
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm">“{edit.source || edit.title}”</p>
                        <Input
                          value={edit.title}
                          aria-label="Task title"
                          onChange={(e) => {
                            patch({ title: e.target.value });
                            if (errors.title) setErrors((p) => ({ ...p, title: false }));
                          }}
                          className={cn("mt-2 font-semibold", errors.title && "border-danger")}
                          placeholder="What needs doing?"
                        />
                      </div>

                      <p className="mt-3 flex items-center text-[11px] text-muted">
                        <Sparkles className="mr-1 h-3 w-3 text-accent" />
                        marks Claude's guess
                      </p>

                      <fieldset className="mt-2">
                        <legend className="mb-1.5 text-sm font-semibold">1 · Which category?</legend>
                        <div className="flex flex-wrap gap-1.5">
                          {categories.map((c) => (
                            <button
                              key={c.key}
                              type="button"
                              aria-pressed={edit.section === c.key}
                              onClick={() => {
                                patch({ section: c.key });
                                setErrors((p) => ({ ...p, section: false }));
                              }}
                              className={cn(chip(edit.section === c.key), "rounded-full")}
                            >
                              {c.label}
                              {guess?.section === c.key && <GuessMark />}
                            </button>
                          ))}
                        </div>
                      </fieldset>

                      <fieldset className="mt-4">
                        <legend className="mb-1.5 text-sm font-semibold">2 · How long will it take?</legend>
                        <div className="grid grid-cols-4 gap-1.5">
                          {PHOTO_TIME_PRESETS.map((m) => {
                            const selected = !otherTime && edit.estimate === String(m);
                            return (
                              <button
                                key={m}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => {
                                  setOtherTime(false);
                                  patch({ estimate: String(m) });
                                  setErrors((p) => ({ ...p, estimate: false }));
                                }}
                                className={chip(selected, errors.estimate)}
                              >
                                {photoMinutesLabel(m)}
                                {guess?.estimate === String(m) && <GuessMark />}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            aria-pressed={otherTime}
                            onClick={() => setOtherTime(true)}
                            className={chip(otherTime, errors.estimate)}
                          >
                            Other
                          </button>
                        </div>
                        {otherTime && (
                          <label className="mt-2 flex items-center gap-2 text-sm text-muted">
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              autoFocus
                              value={edit.estimate}
                              onChange={(e) => {
                                patch({ estimate: e.target.value });
                                setErrors((p) => ({ ...p, estimate: false }));
                              }}
                              className={cn("w-24", errors.estimate && "border-danger")}
                              placeholder="20"
                              aria-label="Minutes"
                            />
                            minutes
                          </label>
                        )}
                        {errors.estimate && (
                          <p className="mt-1 text-xs text-danger">Pick how long it'll take to plan a block for it.</p>
                        )}
                      </fieldset>

                      <fieldset className="mt-4">
                        <legend className="mb-1.5 text-sm font-semibold">3 · How important?</legend>
                        <div className="grid grid-cols-2 gap-1.5">
                          {QUADRANTS.map((q) => {
                            const selected = edit.quadrant === q.key;
                            return (
                              <button
                                key={q.key}
                                type="button"
                                onClick={() => {
                                  patch({ quadrant: selected ? null : q.key });
                                  if (errors.quadrant) setErrors((p) => ({ ...p, quadrant: false }));
                                }}
                                aria-pressed={selected}
                                className={cn(
                                  "flex min-h-[48px] flex-col items-start justify-center rounded-lg border px-2.5 py-1 text-left transition",
                                  selected ? "border-2 border-accent bg-accent/15" : "border-line hover:bg-surface2",
                                  errors.quadrant && !selected && "border-danger/60",
                                )}
                              >
                                <span className={cn("text-xs font-bold", QUADRANT_TONE[q.key])}>
                                  {q.label}
                                  {guess?.quadrant === q.key && <GuessMark />}
                                </span>
                                <span className="text-[10px] leading-tight text-muted">{q.hint}</span>
                              </button>
                            );
                          })}
                        </div>
                        {errors.quadrant && (
                          <p className="mt-1 text-xs text-danger">Pick a quadrant to add this task.</p>
                        )}

                        <div className="mt-3">
                          <div className="mb-1.5 flex items-baseline justify-between gap-2">
                            <span className="text-xs text-muted">One of today's ten? (optional)</span>
                            <span className="text-[11px] text-muted">Greyed = taken</span>
                          </div>
                          <button
                            type="button"
                            aria-pressed={edit.rank == null}
                            onClick={() => patch({ rank: null })}
                            className={cn(chip(edit.rank == null), "mb-1.5 w-full")}
                          >
                            Not a priority
                          </button>
                          <div className="grid grid-cols-5 gap-1.5">
                            {RANKS.map((n) => {
                              const selected = edit.rank === n;
                              const isTaken = taken.has(n) && !selected;
                              return (
                                <button
                                  key={n}
                                  type="button"
                                  disabled={isTaken}
                                  aria-pressed={selected}
                                  aria-label={isTaken ? `P${n} (taken)` : `P${n}`}
                                  onClick={() => patch({ rank: n })}
                                  className={cn(
                                    chip(selected),
                                    "px-0 tabular-nums",
                                    isTaken && "cursor-not-allowed border-surface2 bg-surface2 text-muted/50 hover:bg-surface2",
                                  )}
                                >
                                  P{n}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </fieldset>

                      {category?.hasDueDate && (
                        <label className="mt-4 block text-xs uppercase tracking-wider text-muted">
                          Due (optional)
                          <Input
                            type="date"
                            value={edit.dueDate}
                            onChange={(e) => patch({ dueDate: e.target.value })}
                            className="mt-1"
                          />
                        </label>
                      )}

                      <label className="mt-4 block text-xs uppercase tracking-wider text-muted">
                        Notes
                        <textarea
                          value={edit.notes}
                          onChange={(e) => patch({ notes: e.target.value })}
                          rows={2}
                          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm normal-case tracking-normal text-text outline-none focus:border-accent"
                          placeholder="Optional"
                        />
                      </label>

                      <div className="mt-4 grid grid-cols-[2fr_1fr] gap-2">
                        <Button size="lg" className="h-14" disabled={saving} onClick={() => rule("add")}>
                          <Plus className="mr-2 h-5 w-5" />
                          Add task
                        </Button>
                        <Button
                          variant="secondary"
                          size="lg"
                          className="h-14"
                          disabled={saving}
                          onClick={() => rule("skip")}
                        >
                          <SkipForward className="mr-2 h-5 w-5" />
                          Skip
                        </Button>
                      </div>
                    </>
                  )}

                  {stage === "done" && done && (
                    <div className="space-y-4 py-2">
                      <div className="text-center">
                        <Check className="mx-auto h-10 w-10 text-success" />
                        <p className="mt-2 text-lg font-bold">
                          {done.added} task{done.added === 1 ? "" : "s"} added to {prettyDate(snapshot_date)}
                        </p>
                        {done.booked.length > 0 && (
                          <p className="text-sm text-muted">
                            {done.booked.length} block{done.booked.length === 1 ? "" : "s"} booked on your
                            calendar
                          </p>
                        )}
                      </div>
                      {done.booked.length > 0 && (
                        <ul className="overflow-hidden rounded-xl border border-line text-sm">
                          {done.booked.map((e) => (
                            <li key={e.id} className="flex gap-3 border-b border-line px-3 py-2 last:border-b-0">
                              <span className="w-28 shrink-0 tabular-nums text-muted">
                                {prettyMinutes(minuteOfDay(e.startMinutes))} – {prettyMinutes(minuteOfDay(e.endMinutes))}
                              </span>
                              <span className="min-w-0 truncate">{e.title}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {done.bookingError && (
                        <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                          <p>The tasks are on your board, but booking the blocks failed: {done.bookingError}</p>
                          {done.pending.length > 0 && (
                            <Button
                              variant="secondary"
                              size="sm"
                              className="mt-2"
                              onClick={() => void retryBooking()}
                              disabled={saving}
                            >
                              {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                              Try booking again
                            </Button>
                          )}
                        </div>
                      )}
                      {done.notBooked.length > 0 && (
                        <p className="rounded-lg bg-surface2 px-3 py-2 text-sm text-muted">
                          On your board but not booked — didn't fit the day:{" "}
                          <span className="text-text">{done.notBooked.join(", ")}</span>
                        </p>
                      )}
                      {!done.planned && (
                        <p className="text-center text-sm text-muted">
                          Not booked — block them any time with Add Calendar.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {stage === "review" && queue.length > 0 && (
                <footer className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={undo}
                    disabled={saving || rulings.length === 0}
                    aria-label="Undo last decision"
                  >
                    <Undo2 className="mr-1 h-4 w-4" />
                    Undo
                  </Button>
                  <span className="text-[11px] tabular-nums text-muted">
                    {tally.added} added · {tally.skipped} skipped
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStage("plan")}
                    disabled={saving || tally.added === 0}
                    className="text-accent"
                  >
                    Plan now
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Button>
                </footer>
              )}

              {stage === "done" && (
                <footer className="space-y-2 border-t border-line px-4 py-3">
                  {done && done.booked.length > 0 && (
                    <a
                      href={googleCalendarDayUrl(snapshot_date)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-12 items-center justify-center gap-2 rounded-lg bg-accent text-sm font-semibold text-bg"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Open the day in Google Calendar
                    </a>
                  )}
                  <Button variant="secondary" className="h-11 w-full" onClick={finish} disabled={saving}>
                    Back to the board
                  </Button>
                </footer>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
