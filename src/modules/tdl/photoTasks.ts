// Tasks from a photo: snap a to-do list (handwritten page, whiteboard, sticky
// notes), have Claude draft each item into a task, then review and edit the
// drafts one at a time before anything lands on the board.
//
// Propose-then-confirm, like the email review pass: the vision call writes
// nothing, every ruling is held in the modal, and only confirming creates the
// tasks. Undo is free, and closing half-way leaves the board as it was.
//
// Pure: no db, no sync, no fetch.
import type { TdlQuadrant } from "@/lib/database.types";
import { validateDraft, type ComposerErrors } from "./composer";
import { QUADRANTS } from "./quadrant";
import type { SectionConfig } from "./sections";

// The category a task drafted from a photo falls back to when Claude doesn't
// suggest one, remembered per device like the quick-add bar's pick.
export const PHOTO_TASKS_CATEGORY_STORAGE_KEY = "tdl:photoTasksCategory";

// One item as /api/receipt-scan's kind:"todo-photo" returns it. Every field is
// Claude's reading of the page — advice the reviewer overrules, never trusted
// as-is, so it is all re-checked in normaliseDrafts.
export interface RawPhotoTask {
  source?: unknown;
  title?: unknown;
  notes?: unknown;
  minutes?: unknown;
  due_date?: unknown;
  quadrant?: unknown;
  category?: unknown;
  crossed_out?: unknown;
}

// A draft as the review card edits it. Text fields stay as raw strings ("" =
// not given) so the inputs bind straight to them.
export interface PhotoTaskDraft {
  key: string;
  // What is written on the page, kept so a misread can be caught.
  source: string;
  title: string;
  notes: string;
  estimate: string;
  dueDate: string;
  quadrant: TdlQuadrant | null;
  section: string;
  crossedOut: boolean;
}

export type PhotoAction = "add" | "skip";

export interface PhotoRuling {
  draft: PhotoTaskDraft;
  action: PhotoAction;
}

const QUADRANT_KEYS = new Set<string>(QUADRANTS.map((q) => q.key));

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

// A real calendar date in YYYY-MM-DD, so "2026-02-30" from a misread can't
// reach the date input.
export function isIsoDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// Clean up the model's drafts: drop blank items, fall back to the page wording
// for a missing title, keep only category keys and quadrants that exist, and
// only plausible minutes and dates. Items crossed out on the page go to the
// back — they're usually done already, so the live ones are reviewed first —
// but still shown, since the reviewer decides.
export function normaliseDrafts(
  raw: readonly RawPhotoTask[],
  categories: readonly Pick<SectionConfig, "key">[],
  fallbackSection: string,
): PhotoTaskDraft[] {
  const keys = new Set(categories.map((c) => c.key));
  const drafts = raw
    .map((r, i): PhotoTaskDraft | null => {
      const source = text(r.source);
      const title = text(r.title) || source;
      if (!title) return null;
      const category = text(r.category);
      const quadrant = text(r.quadrant);
      const minutes =
        typeof r.minutes === "number" && Number.isFinite(r.minutes) ? Math.round(r.minutes) : 0;
      const due = text(r.due_date);
      return {
        key: `p${i}`,
        source,
        title,
        notes: text(r.notes),
        estimate: minutes > 0 ? String(minutes) : "",
        dueDate: isIsoDate(due) ? due : "",
        quadrant: QUADRANT_KEYS.has(quadrant) ? (quadrant as TdlQuadrant) : null,
        section: keys.has(category) ? category : fallbackSection,
        crossedOut: r.crossed_out === true,
      };
    })
    .filter((d): d is PhotoTaskDraft => d !== null);
  return [...drafts.filter((d) => !d.crossedOut), ...drafts.filter((d) => d.crossedOut)];
}

export interface PhotoTaskInput {
  snapshot_date: string;
  section: string;
  is_recurring: false;
  title: string;
  notes: string | null;
  eisenhower_quadrant: TdlQuadrant;
  time_estimate_min: number | null;
  due_date: string | null;
}

export type PhotoValidation =
  | { ok: true; input: PhotoTaskInput }
  | { ok: false; errors: ComposerErrors };

// The page wording rides along in the notes when the drafted title reworded
// it, so a handwriting misread can be traced back to what was written.
export function photoTaskNotes(draft: Pick<PhotoTaskDraft, "notes" | "source" | "title">): string | null {
  const notes = draft.notes.trim();
  const source = draft.source.trim();
  const reworded = source !== "" && source.toLowerCase() !== draft.title.trim().toLowerCase();
  const lines = [notes || null, reworded ? `From photo: “${source}”` : null].filter(Boolean);
  return lines.length > 0 ? lines.join("\n") : null;
}

// The same gate the new-task composer applies (title, quadrant, and minutes
// when the category asks for them), so a task added from a photo is held to
// the rules a hand-typed one is. Fields the category doesn't show are dropped,
// matching what the composer would have let you enter.
export function validatePhotoDraft(
  draft: PhotoTaskDraft,
  categories: readonly SectionConfig[],
  snapshot_date: string,
): PhotoValidation {
  const category = categories.find((c) => c.key === draft.section);
  const result = validateDraft({
    title: draft.title,
    estimate: category?.hasTimeEstimate ? draft.estimate : "",
    quadrant: draft.quadrant,
    section: category ? draft.section : null,
    requiresEstimate: category?.hasTimeEstimate ?? false,
  });
  if (!result.ok || !draft.quadrant) return { ok: false, errors: result.errors };
  return {
    ok: true,
    input: {
      snapshot_date,
      section: draft.section,
      is_recurring: false,
      title: result.title,
      notes: photoTaskNotes(draft),
      eisenhower_quadrant: draft.quadrant,
      time_estimate_min: category?.hasTimeEstimate ? result.estimate : null,
      due_date: category?.hasDueDate && isIsoDate(draft.dueDate) ? draft.dueDate : null,
    },
  };
}

export function summarisePhotoReview(rulings: readonly PhotoRuling[]): {
  added: number;
  skipped: number;
} {
  const added = rulings.filter((r) => r.action === "add").length;
  return { added, skipped: rulings.length - added };
}

export function describePhotoReview(rulings: readonly PhotoRuling[]): string {
  const { added, skipped } = summarisePhotoReview(rulings);
  if (added + skipped === 0) return "Nothing reviewed";
  return [
    added > 0 ? `${added} task${added === 1 ? "" : "s"} added` : null,
    skipped > 0 ? `${skipped} skipped` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
