import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  ScanText,
  SkipForward,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth";
import { cn, prettyDate } from "@/lib/utils";
import { useCategories } from "../categories";
import type { ComposerErrors } from "../composer";
import { loadQuickAddCategory, resolveQuickAddCategory } from "../composer";
import { QUADRANTS } from "../quadrant";
import { createItem } from "../repo";
import {
  PHOTO_TASKS_CATEGORY_STORAGE_KEY,
  describePhotoReview,
  normaliseDrafts,
  summarisePhotoReview,
  validatePhotoDraft,
  type PhotoAction,
  type PhotoRuling,
  type PhotoTaskDraft,
} from "../photoTasks";
import { readTodoPhoto } from "../photoTasksApi";

type Stage = "pick" | "reading" | "review";

const NO_ERRORS: ComposerErrors = { title: false, estimate: false, quadrant: false, section: false };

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

// Photograph a to-do list and turn it into tasks: Claude drafts one task per
// item, then each draft is reviewed and edited on its own card — add it or
// skip it — before anything is written. Confirming creates the added ones on
// the viewed day through the normal offline-first path.
export function PhotoTasksButton({ snapshot_date }: { snapshot_date: string }) {
  const { session } = useAuth();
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
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const finished = stage === "review" && index >= queue.length;
  const tally = summarisePhotoReview(rulings);
  const category = edit ? categories.find((c) => c.key === edit.section) : undefined;

  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );

  function reset() {
    setStage("pick");
    setError(null);
    setReadNote(null);
    setQueue([]);
    setIndex(0);
    setRulings([]);
    setEdit(null);
    setErrors(NO_ERRORS);
    setPhotoUrl(null);
    setPhotoExpanded(false);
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
      setEdit(drafts[0] ?? null);
      setErrors(NO_ERRORS);
      setReadNote(drafts.length === 0 ? result.error ?? "No tasks found on that photo." : null);
      setStage("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the photo");
      setStage("pick");
    }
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
    setEdit(queue[next] ?? null);
    setErrors(NO_ERRORS);
  }

  function undo() {
    if (rulings.length === 0 || saving) return;
    const last = rulings[rulings.length - 1];
    setRulings((prev) => prev.slice(0, -1));
    setIndex(index - 1);
    // Back onto the card as it was ruled, edits and all.
    setEdit(last.draft);
    setErrors(NO_ERRORS);
  }

  async function confirm() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      for (const r of rulings) {
        if (r.action !== "add") continue;
        const v = validatePhotoDraft(r.draft, categories, snapshot_date);
        if (v.ok) await createItem(v.input);
      }
      setNote(describePhotoReview(rulings));
      setOpen(false);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the tasks");
    } finally {
      setSaving(false);
    }
  }

  function close() {
    if (saving) return;
    setOpen(false);
    setNote(
      rulings.length > 0
        ? `Closed without saving — ${rulings.length} decision${rulings.length === 1 ? "" : "s"} discarded`
        : null,
    );
    reset();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={start} disabled={!session}>
          <Camera className="mr-1 h-4 w-4" />
          Tasks from photo
        </Button>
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
                    <h2 className="truncate text-base font-semibold">Tasks from photo</h2>
                    {stage === "review" && queue.length > 0 && (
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
                {stage === "review" && queue.length > 0 && (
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
                )}
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                {error && (
                  <p className="mb-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                )}

                {photoUrl && stage !== "pick" && (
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
                  <div className="space-y-3">
                    <p className="text-sm text-muted">
                      Snap a handwritten list, whiteboard or sticky notes. Each item is drafted into a
                      task for you to check, edit and add one at a time — nothing is saved until you
                      confirm. Tasks land on {prettyDate(snapshot_date)}.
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
                      <p className="mt-1 text-xs text-muted">
                        Confirm to add {tally.added === 1 ? "it" : "them"} to {prettyDate(snapshot_date)}.
                      </p>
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
                    </div>

                    <div className="mt-4 space-y-3">
                      <label className="block text-xs uppercase tracking-wider text-muted">
                        Task title
                        <Input
                          value={edit.title}
                          onChange={(e) => {
                            patch({ title: e.target.value });
                            if (errors.title) setErrors((p) => ({ ...p, title: false }));
                          }}
                          className={cn("mt-1", errors.title && "border-danger")}
                          placeholder="What needs doing?"
                        />
                      </label>
                      <label className="block text-xs uppercase tracking-wider text-muted">
                        Category
                        <select
                          value={edit.section}
                          onChange={(e) => {
                            patch({ section: e.target.value });
                            setErrors((p) => ({ ...p, section: false, estimate: false }));
                          }}
                          className="mt-1 h-11 w-full rounded-lg border border-line bg-surface px-2 text-sm text-text outline-none focus:border-accent"
                        >
                          {categories.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div>
                        <div className="mb-1 text-xs uppercase tracking-wider text-muted">Eisenhower priority</div>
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
                                title={`${q.label} — ${q.hint}`}
                                className={cn(
                                  "flex min-h-[44px] flex-col items-start justify-center rounded-lg border px-2 py-1 text-left transition",
                                  selected
                                    ? "border-accent bg-accent/15 text-text"
                                    : "border-line text-muted hover:bg-surface2",
                                  errors.quadrant && !selected && "border-danger/60",
                                )}
                              >
                                <span className="text-[11px] font-semibold uppercase leading-tight">
                                  {q.short} · {q.label}
                                </span>
                                <span className="text-[10px] leading-tight text-muted">{q.hint}</span>
                              </button>
                            );
                          })}
                        </div>
                        {errors.quadrant && (
                          <p className="mt-1 text-xs text-danger">Pick a quadrant to add this task.</p>
                        )}
                      </div>

                      {(category?.hasTimeEstimate || category?.hasDueDate) && (
                        <div className="grid grid-cols-2 gap-2">
                          {category?.hasTimeEstimate && (
                            <label className="block text-xs uppercase tracking-wider text-muted">
                              Minutes
                              <Input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                value={edit.estimate}
                                onChange={(e) => {
                                  patch({ estimate: e.target.value });
                                  if (errors.estimate) setErrors((p) => ({ ...p, estimate: false }));
                                }}
                                className={cn("mt-1", errors.estimate && "border-danger")}
                                placeholder="30"
                              />
                            </label>
                          )}
                          {category?.hasDueDate && (
                            <label className="block text-xs uppercase tracking-wider text-muted">
                              Due
                              <Input
                                type="date"
                                value={edit.dueDate}
                                onChange={(e) => patch({ dueDate: e.target.value })}
                                className="mt-1"
                              />
                            </label>
                          )}
                        </div>
                      )}
                      {errors.estimate && (
                        <p className="-mt-1 text-xs text-danger">
                          {category?.label ?? "This category"} needs a minutes estimate.
                        </p>
                      )}

                      <label className="block text-xs uppercase tracking-wider text-muted">
                        Notes
                        <textarea
                          value={edit.notes}
                          onChange={(e) => patch({ notes: e.target.value })}
                          rows={2}
                          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm normal-case tracking-normal text-text outline-none focus:border-accent"
                          placeholder="Optional"
                        />
                      </label>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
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
              </div>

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
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] tabular-nums text-muted">
                      {tally.added} added · {tally.skipped} skipped
                    </span>
                    <Button size="sm" onClick={() => void confirm()} disabled={saving || tally.added === 0}>
                      {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                      {saving ? "Saving…" : `Add ${tally.added}`}
                    </Button>
                  </div>
                </footer>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
