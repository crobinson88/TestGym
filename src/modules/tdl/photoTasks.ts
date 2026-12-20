// Tasks from a photo: snap a to-do list (handwritten page, whiteboard, sticky
// notes), have Claude draft each item into a task, then review and edit the
// drafts one at a time before anything lands on the board.
//
// Each card asks three things — category, how long, how important (quadrant
// plus an optional P1–P10 slot) — and the added tasks are then laid out on the
// day's calendar around existing events, so the list can be time-blocked.
//
// Propose-then-confirm, like the email review pass: the vision call writes
// nothing, every ruling is held in the modal, and only confirming creates the
// tasks (and books the blocks). Undo is free, and closing half-way leaves the
// board as it was.
//
// Pure: no db, no sync, no fetch.
import type { TdlQuadrant } from "@/lib/database.types";
import { CALENDAR_SOURCE_LABEL, type CalendarCandidate } from "./calendar";
import { validateDraft, type ComposerErrors } from "./composer";
import { clampRank } from "./priority";
import { QUADRANTS, QUADRANT_BY_KEY, quadrantOrder } from "./quadrant";
import type { SectionConfig } from "./sections";

// The category a task drafted from a photo falls back to when Claude doesn't
// suggest one, remembered per device like the quick-add bar's pick.
export const PHOTO_TASKS_CATEGORY_STORAGE_KEY = "tdl:photoTasksCategory";

// One-tap answers to "how long will it take?". Anything else is typed.
export const PHOTO_TIME_PRESETS = [15, 30, 45, 60, 90, 120, 180] as const;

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
  // Optional slot among the day's ten priorities; null = not ranked.
  rank: number | null;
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
        rank: null,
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
  time_estimate_min: number;
  due_date: string | null;
}

export type PhotoValidation =
  | { ok: true; input: PhotoTaskInput; rank: number | null }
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

// The new-task composer's gate (title, quadrant, category) plus minutes on
// every task, whatever the category: a task from a photo is headed for a time
// block, and a block needs a length. The estimate is kept on the task so Add
// Calendar can block it later too. A due date the category doesn't show is
// dropped, matching what the composer would have let you enter.
export function validatePhotoDraft(
  draft: PhotoTaskDraft,
  categories: readonly SectionConfig[],
  snapshot_date: string,
): PhotoValidation {
  const category = categories.find((c) => c.key === draft.section);
  const result = validateDraft({
    title: draft.title,
    estimate: draft.estimate,
    quadrant: draft.quadrant,
    section: category ? draft.section : null,
    requiresEstimate: true,
  });
  if (!result.ok || !draft.quadrant || result.estimate == null) {
    return { ok: false, errors: result.errors };
  }
  return {
    ok: true,
    input: {
      snapshot_date,
      section: draft.section,
      is_recurring: false,
      title: result.title,
      notes: photoTaskNotes(draft),
      eisenhower_quadrant: draft.quadrant,
      time_estimate_min: result.estimate,
      due_date: category?.hasDueDate && isIsoDate(draft.dueDate) ? draft.dueDate : null,
    },
    rank: clampRank(draft.rank),
  };
}

// Priority slots a card can't take: the ranks already held on the day, plus
// those claimed by tasks added earlier in this review (ranks are unique per
// day, and none of these exist yet to be displaced).
export function takenPhotoRanks(
  dayRanks: ReadonlySet<number>,
  rulings: readonly PhotoRuling[],
): Set<number> {
  const out = new Set(dayRanks);
  for (const r of rulings) if (r.action === "add" && r.draft.rank != null) out.add(r.draft.rank);
  return out;
}

// "Use Claude's guesses": every live draft that already passes the gate is
// added as read and moved to the front of the queue, so the review resumes on
// the ones that still need an answer (or a crossed-out item). Rulings stay
// paired with queue positions, so Undo walks back through the auto-added ones
// like any other.
export function acceptGuesses(
  queue: readonly PhotoTaskDraft[],
  categories: readonly SectionConfig[],
  snapshot_date: string,
): { queue: PhotoTaskDraft[]; rulings: PhotoRuling[] } {
  const ok = (d: PhotoTaskDraft) =>
    !d.crossedOut && validatePhotoDraft(d, categories, snapshot_date).ok;
  const accepted = queue.filter(ok);
  return {
    queue: [...accepted, ...queue.filter((d) => !ok(d))],
    rulings: accepted.map((draft) => ({ draft, action: "add" as const })),
  };
}

// The added tasks as calendar candidates, in the order the day should take
// them: ranked first (P1 → P10), then by quadrant (Do First → Schedule →
// Delegate → Eliminate), the page's order breaking ties. The source drives the
// timeline's tint and the event description, matching Add Calendar's.
export function photoPlanCandidates(
  rulings: readonly PhotoRuling[],
  categories: readonly SectionConfig[],
  snapshot_date: string,
): CalendarCandidate[] {
  const added = rulings
    .map((r, i) => ({ r, i, v: validatePhotoDraft(r.draft, categories, snapshot_date) }))
    .filter((x) => x.r.action === "add" && x.v.ok);
  added.sort((a, b) => {
    const ra = a.r.draft.rank ?? Infinity;
    const rb = b.r.draft.rank ?? Infinity;
    if (ra !== rb) return ra - rb;
    const qa = quadrantOrder(a.r.draft.quadrant);
    const qb = quadrantOrder(b.r.draft.quadrant);
    return qa !== qb ? qa - qb : a.i - b.i;
  });
  return added.map(({ r, v }) => {
    const d = r.draft;
    const input = v.ok ? v.input : null;
    const ranked = d.rank != null;
    const doFirst = d.quadrant === "do_first";
    const label = categories.find((c) => c.key === d.section)?.label ?? d.section;
    return {
      id: d.key,
      title: ranked ? `P${d.rank} · ${input?.title ?? d.title}` : (input?.title ?? d.title),
      timeEstimateMin: input?.time_estimate_min ?? null,
      source: ranked ? "priorities" : doFirst ? "do_first" : "category",
      sourceLabel: ranked
        ? CALENDAR_SOURCE_LABEL.priorities
        : doFirst
          ? CALENDAR_SOURCE_LABEL.do_first
          : d.quadrant
            ? `${label} · ${QUADRANT_BY_KEY[d.quadrant].label}`
            : label,
    };
  });
}

// "1h 30m" — the length a card's chip or summary reads.
export function photoMinutesLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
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
