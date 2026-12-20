import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  CalendarClock,
  Check,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Repeat,
  SkipForward,
  SlidersHorizontal,
  Star,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn, prettyDate } from "@/lib/utils";
import { useCategories } from "../categories";
import { MAX_PRIORITY_RANK, prioritySlots, usedRanks } from "../priority";
import {
  SHORTLIST_LIMIT,
  cutIds,
  demote,
  describeShortlist,
  emptyShortlist,
  isNominated,
  moveNomination,
  nominate,
  denominate,
  pickedIds,
  promote,
  rankAssignments,
  seedFromRanked,
  type Shortlist,
} from "../priorityShortlist";
import {
  applyPriorityShortlist,
  archiveItem,
  clearPriorityRanks,
  setPriorityRank,
  updateItem,
} from "../repo";
import { statusLabel, statusOptionsFor } from "../status";
import {
  collectStatusQueue,
  describeStatusPass,
  isNoOp,
  rankChanged,
  summariseStatusPass,
  type StatusCard,
  type StatusDecision,
  type StatusPassAction,
} from "../statusPass";
import type { LocalTdlItem, TdlItemRow, TdlStatus } from "../types";
import { PriorityShortlistStep } from "./PriorityShortlistStep";
import { STATUS_CLASSES, StatusPill } from "./StatusPill";
import type { RenderTrigger } from "./toolTrigger";

function staleText(card: StatusCard): string {
  if (card.stale === 0) return "Worked today";
  return `No progress in ${card.stale} day${card.stale === 1 ? "" : "s"}`;
}

function snapshotOf(item: LocalTdlItem): StatusDecision["before"] {
  return {
    status: item.status,
    last_worked_at: item.last_worked_at ?? null,
    is_archived: item.is_archived,
    priority_rank: item.priority_rank ?? null,
  };
}

// Walks the day's live tasks one card at a time and sets each one's status —
// the Triage flow's rhythm (one decision per tap, each written as it is made,
// the last one always undoable) aimed at the status rather than at whether the
// task stays on the board. Recurring dailies are included, since re-stating
// them is exactly what they are for.
//
// Two things ride alongside the status, because re-reading a task is also when
// you notice them: its **priority** (set from the card without advancing the
// pass — a priority is not a ruling, the card still wants a status) and
// **Archive**, which is a ruling: the task is done with the board, not just
// with today, so it ends the card like any status would.
//
// Priority comes in two gestures, because the two questions it answers are not
// the same. "This is P3" can be answered on the card and is written there and
// then. "This might be one of today's ten" cannot — you only know whether it
// beats the others once you have seen them all — so it is **tagged a potential
// priority** and settled later, against the rest of the shortlist. Both land on
// the same shortlist so the two can never disagree, and the shortlist is the
// one part of this flow that is propose-then-confirm: tags write nothing until
// the cut is made.
export function StatusPassButton({
  snapshot_date,
  items,
  renderTrigger,
}: {
  renderTrigger?: RenderTrigger;
  snapshot_date: string;
  items: LocalTdlItem[];
}) {
  const categories = useCategories();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // The pass is snapshotted when the modal opens: its own writes drop rows out
  // of `items`, which would otherwise reshuffle the queue under the user's thumb.
  const [queue, setQueue] = useState<StatusCard[]>([]);
  const [index, setIndex] = useState(0);
  const [decisions, setDecisions] = useState<StatusDecision[]>([]);
  // The rank set while the current card is up. `undefined` = untouched, so the
  // picker falls back to the snapshot's own rank.
  const [rank, setRank] = useState<number | null | undefined>(undefined);
  // The candidates for today's ten, held in state and written only at the cut.
  const [shortlist, setShortlist] = useState<Shortlist>(emptyShortlist);
  // Whether the user has touched the shortlist at all this pass. A day that is
  // already prioritised seeds the shortlist, so without this a pass where
  // priorities were never mentioned would still end on a cut screen.
  const [touched, setTouched] = useState(false);
  const [cutMade, setCutMade] = useState(false);
  // Clearing the priority list is a bulk write with no undo, so it takes two
  // taps: the first arms it, the second (within a few seconds) fires it.
  const [confirmClear, setConfirmClear] = useState(false);

  const pending = useMemo(
    () => collectStatusQueue(items, snapshot_date),
    [items, snapshot_date],
  );

  // A day change drops a half-finished pass rather than carrying it over.
  useEffect(() => {
    setOpen(false);
    setNote(null);
  }, [snapshot_date]);

  const labelBySection = useMemo(
    () => new Map(categories.map((c) => [c.key, c.label])),
    [categories],
  );

  // Every live item on the day, not just the queue: the shortlist can hold a
  // task the pass itself never shows (one already ranked but already done).
  const itemById = useMemo(
    () => new Map(items.map((i) => [i.id, i])),
    [items],
  );

  // Live, not snapshotted: a rank taken during the pass must show as taken on
  // the cards still to come.
  const takenRanks = useMemo(() => usedRanks(items), [items]);

  function openModal() {
    setQueue(pending);
    setIndex(0);
    setDecisions([]);
    setRank(undefined);
    // Start from the day's existing priorities so a new candidate competes with
    // them for a slot, rather than silently displacing whoever held its rank.
    setShortlist(seedFromRanked(items));
    setTouched(false);
    setCutMade(false);
    setConfirmClear(false);
    setNote(null);
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
    const parts = [
      decisions.length > 0 ? describeStatusPass(decisions) : null,
      cutMade ? describeShortlist(shortlist) : null,
    ].filter(Boolean);
    setNote(parts.length > 0 ? parts.join(" · ") : null);
  }

  const card: StatusCard | undefined = queue[index];
  // The queue is a snapshot, but ranks move under it (a pick displaces a
  // sibling, a clear wipes the lot), so rank and the undo snapshot read the
  // live row.
  const liveCardItem = card ? (itemById.get(card.item.id) ?? card.item) : undefined;

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  useEffect(() => setConfirmClear(false), [index]);
  const atEnd = index >= queue.length;
  // The cut: shown once, when the queue runs out. However many were tagged,
  // the list is sorted here and nowhere else.
  const needsCut = atEnd && touched && !cutMade;
  const view: "card" | "shortlist" | "summary" = needsCut
    ? "shortlist"
    : atEnd
      ? "summary"
      : "card";

  async function record(action: StatusPassAction) {
    if (!card || busy) return;
    setBusy(true);
    try {
      const item = liveCardItem ?? card.item;
      const before = snapshotOf(item);
      if (action === "archive") await archiveItem(item.id);
      else if (!isNoOp(item, action))
        await updateItem(item.id, { status: action as TdlStatus });
      setDecisions((prev) => [
        ...prev,
        { id: item.id, title: item.title, action, rank, before },
      ]);
      setIndex((i) => i + 1);
      setRank(undefined);
    } finally {
      setBusy(false);
    }
  }

  // Tagging writes nothing: it nominates the task for the sort at the end of
  // the pass. There is no cap and no interruption — tag as many as the day
  // deserves. Like the rank picker, it does not advance: the card still wants
  // a status.
  function toggleTag() {
    if (!card || busy) return;
    const id = card.item.id;
    setShortlist((s) => (isNominated(s, id) ? denominate(s, id) : nominate(s, id)));
    setTouched(true);
  }

  // Naming an exact rank is still written on the spot, but it also joins the
  // shortlist, so the final cut sees every candidate however it was nominated.
  async function changeRank(next: number | null) {
    if (!card || busy) return;
    setBusy(true);
    try {
      const id = card.item.id;
      await setPriorityRank(id, next);
      setRank(next);
      setShortlist((s) => (next == null ? denominate(s, id) : nominate(s, id)));
      setTouched(true);
    } finally {
      setBusy(false);
    }
  }

  // Reset the day's priority list mid-pass: every rank on the day is cleared
  // and the shortlist emptied, so the ten can be rebuilt from scratch as the
  // walk continues. Nothing is left to cut, so the end-of-pass sort only comes
  // back if something is tagged or ranked afterwards.
  async function clearPriorities() {
    if (busy) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setBusy(true);
    try {
      await clearPriorityRanks(snapshot_date);
      setShortlist(emptyShortlist());
      setRank(undefined);
      setTouched(false);
      setConfirmClear(false);
    } finally {
      setBusy(false);
    }
  }

  // Put the last ruling back and step onto its card again. Status, its
  // last-worked stamp, the archive flag and the rank are the only fields the
  // flow touches; the stamp is restored explicitly so a rewind can't leave
  // today's date on a task that was never actually worked. A rank goes back
  // through setPriorityRank so per-day uniqueness still holds — it does not
  // hand the rank back to whatever sibling was displaced to free it.
  async function undo() {
    const last = decisions[decisions.length - 1];
    if (!last || busy) return;
    setBusy(true);
    try {
      const patch: Partial<TdlItemRow> = {};
      if (last.action === "archive")
        patch.is_archived = last.before.is_archived;
      else if (last.action !== "skip" && last.action !== last.before.status) {
        patch.status = last.before.status;
        patch.last_worked_at = last.before.last_worked_at;
      }
      if (Object.keys(patch).length > 0) await updateItem(last.id, patch);
      if (rankChanged(last))
        await setPriorityRank(last.id, last.before.priority_rank);
      setDecisions((prev) => prev.slice(0, -1));
      setIndex((i) => Math.max(0, i - 1));
      setRank(undefined);
    } finally {
      setBusy(false);
    }
  }

  // The cut: picks take ranks 1…n in the order shown, and everyone else on the
  // shortlist is pushed to Do First. The one write the shortlist ever makes.
  async function applyCut() {
    if (busy) return;
    setBusy(true);
    try {
      await applyPriorityShortlist(
        snapshot_date,
        rankAssignments(shortlist),
        cutIds(shortlist),
      );
      setCutMade(true);
    } finally {
      setBusy(false);
    }
  }

  // Leaving the pass early still owes the shortlist a cut — the tags are the
  // whole reason they were collected, so "Finish" ends the walk and lands on
  // the cut screen rather than dropping them.
  function finishPass() {
    if (busy) return;
    if (touched && !cutMade) {
      setIndex(queue.length);
      return;
    }
    closeModal();
  }

  const count = pending.length;
  const tally = summariseStatusPass(decisions);
  const options: TdlStatus[] = card ? statusOptionsFor(card.item.section) : [];
  const currentRank =
    rank !== undefined ? rank : (liveCardItem?.priority_rank ?? null);
  const tagged = card ? isNominated(shortlist, card.item.id) : false;
  const slots = card
    ? prioritySlots(items, { id: card.item.id, rank: currentRank })
    : [];
  const filledSlots = slots.filter((s) => s.item).length;
  const pickedCount = pickedIds(shortlist).length;
  const cutCount = cutIds(shortlist).length;
  const canClear = shortlist.nominated.length > 0 || takenRanks.size > 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {renderTrigger ? (
          renderTrigger({ onClick: openModal, label: "Status pass", count, disabled: count === 0 })
        ) : (
          <Button
          variant="secondary"
          size="sm"
          onClick={openModal}
          disabled={count === 0}
        >
          <SlidersHorizontal className="mr-1 h-4 w-4" />
          {count === 0 ? "Nothing to update" : `Statuses · ${count}`}
        </Button>
        )}
        {note && <span className="text-xs text-success">{note}</span>}
      </div>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Update statuses"
            onClick={() => (busy ? null : closeModal())}
          >
            <div
              className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-2xl border border-line bg-surface sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <header className="border-b border-line px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {view === "shortlist" ? (
                      <Flag className="h-5 w-5 shrink-0 text-warn" />
                    ) : (
                      <SlidersHorizontal className="h-5 w-5 shrink-0 text-accent" />
                    )}
                    <h2 className="truncate text-base font-semibold">
                      {view === "shortlist"
                        ? "Pick today's priorities"
                        : "Update statuses"}
                    </h2>
                    <span className="shrink-0 text-xs tabular-nums text-muted">
                      {view === "shortlist"
                        ? `${pickedCount}/${SHORTLIST_LIMIT}`
                        : atEnd
                          ? `${queue.length} of ${queue.length}`
                          : `${index + 1} of ${queue.length}`}
                    </span>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={closeModal}
                    disabled={busy}
                    aria-label="Close"
                    className="h-9 w-9 shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <div
                  className="mt-2 h-1 overflow-hidden rounded-full bg-surface2"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={queue.length}
                  aria-valuenow={Math.min(index, queue.length)}
                >
                  <div
                    className="h-full bg-accent transition-all"
                    style={{
                      width: `${queue.length === 0 ? 0 : (Math.min(index, queue.length) / queue.length) * 100}%`,
                    }}
                  />
                </div>
              </header>

              {view !== "shortlist" && view !== "summary" && card && (
                <div className="shrink-0 border-b border-line px-4 pt-4 pb-3">
                  <div className="rounded-xl border border-line bg-surface2 p-4">
                    <h3 className="break-words text-lg font-semibold leading-snug">
                      {card.item.title}
                    </h3>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted">
                        {labelBySection.get(card.item.section) ??
                          card.item.section}
                      </span>
                      <StatusPill
                        status={card.item.status}
                        section={card.item.section}
                        compact
                      />
                      {currentRank != null && (
                        <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
                          P{currentRank}
                        </span>
                      )}
                      {card.item.is_recurring && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted">
                          <Repeat className="h-3 w-3 shrink-0" />
                          Daily
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        {staleText(card)}
                      </span>
                      {card.item.due_date && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3 w-3 shrink-0" />
                          due {prettyDate(card.item.due_date)}
                        </span>
                      )}
                      {card.item.time_estimate_min != null && (
                        <span>{card.item.time_estimate_min}m</span>
                      )}
                    </div>
                    {card.item.notes && (
                      <p className="mt-3 max-h-[25vh] overflow-y-auto overscroll-contain whitespace-pre-wrap break-words border-t border-line pt-3 text-sm text-muted">
                        {card.item.notes}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                {view === "shortlist" ? (
                  <PriorityShortlistStep
                    shortlist={shortlist}
                    itemById={itemById}
                    labelBySection={labelBySection}
                    busy={busy}
                    onPromote={(id) => setShortlist((s) => promote(s, id))}
                    onDemote={(id) => setShortlist((s) => demote(s, id))}
                    onMove={(id, delta) =>
                      setShortlist((s) => moveNomination(s, id, delta))
                    }
                    onRemove={(id) => setShortlist((s) => denominate(s, id))}
                  />
                ) : view === "summary" ? (
                  <div className="py-6 text-center">
                    <Check className="mx-auto h-10 w-10 text-success" />
                    <p className="mt-3 text-base font-semibold">
                      {queue.length === 0
                        ? "Nothing to update"
                        : "Pass complete"}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {describeStatusPass(decisions)}
                    </p>
                    {cutMade && (
                      <p className="mt-1 text-sm text-muted">
                        {describeShortlist(shortlist)}
                      </p>
                    )}
                  </div>
                ) : card ? (
                  <>
                    <p className="text-xs uppercase tracking-wider text-muted">
                      Priority
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={toggleTag}
                        aria-pressed={tagged}
                        className={cn(
                          "flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition active:scale-[0.99] disabled:opacity-50",
                          tagged
                            ? "border-warn/50 bg-warn/15 text-warn"
                            : "border-line bg-surface2 text-muted",
                        )}
                      >
                        <Star
                          className={cn(
                            "h-4 w-4 shrink-0",
                            tagged && "fill-current",
                          )}
                        />
                        <span className="flex min-w-0 flex-col items-start text-left leading-tight">
                          <span className="max-w-full truncate">
                            {tagged
                              ? "Tagged a potential priority"
                              : "Tag as potential priority"}
                          </span>
                          <span className="max-w-full truncate text-[11px] font-normal tabular-nums opacity-80">
                            {shortlist.nominated.length} tagged
                            {cutCount > 0 && " · sorted at the end"}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busy || !canClear}
                        onClick={() => void clearPriorities()}
                        aria-label={
                          confirmClear
                            ? "Confirm clearing today's priorities"
                            : "Clear today's priorities"
                        }
                        className={cn(
                          "flex h-12 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40",
                          confirmClear
                            ? "border-danger/50 bg-danger/15 text-danger"
                            : "border-line bg-surface2 text-muted",
                        )}
                      >
                        <Eraser className="h-4 w-4 shrink-0" />
                        {confirmClear ? "Clear all?" : "Clear"}
                      </button>
                    </div>
                    <div className="relative mt-2">
                      <Flag
                        className={cn(
                          "pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2",
                          currentRank != null ? "text-warn" : "text-muted",
                        )}
                      />
                      <select
                        value={currentRank ?? ""}
                        disabled={busy}
                        onChange={(e) => {
                          const v = e.currentTarget.value;
                          void changeRank(v === "" ? null : Number(v));
                        }}
                        aria-label="Priority rank"
                        className={cn(
                          "h-12 w-full cursor-pointer appearance-none rounded-xl border border-line bg-surface2 pl-10 pr-3 text-sm font-semibold outline-none focus:border-accent disabled:opacity-50",
                          currentRank != null ? "text-warn" : "text-muted",
                        )}
                      >
                        <option value="">Not a priority</option>
                        {Array.from(
                          { length: MAX_PRIORITY_RANK },
                          (_, i) => i + 1,
                        ).map((n) => (
                          <option
                            key={n}
                            value={n}
                            disabled={takenRanks.has(n) && n !== currentRank}
                          >
                            Priority {n}
                            {takenRanks.has(n) && n !== currentRank
                              ? " (taken)"
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="mt-3 rounded-xl border border-line">
                      <div className="flex items-center justify-between px-3 pt-2 text-[11px] text-muted">
                        <span className="uppercase tracking-wider">
                          Today's priorities
                        </span>
                        <span className="tabular-nums">
                          {filledSlots}/{MAX_PRIORITY_RANK}
                        </span>
                      </div>
                      <ol
                        aria-label="Today's priorities"
                        className="divide-y divide-line px-1 pb-1 pt-1"
                      >
                        {slots.map(({ rank: n, item: holder }) => {
                          const isThis = holder?.id === card.item.id;
                          const free = holder == null;
                          return (
                            <li key={n}>
                              <button
                                type="button"
                                disabled={busy || (!free && !isThis)}
                                onClick={() =>
                                  void changeRank(isThis ? null : n)
                                }
                                aria-label={
                                  free
                                    ? `Make this priority ${n}`
                                    : isThis
                                      ? `Remove this from priority ${n}`
                                      : `Priority ${n}: ${holder.title}`
                                }
                                className={cn(
                                  "flex min-h-[44px] w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition disabled:cursor-default",
                                  isThis && "bg-accent/15 text-accent",
                                  free && "text-muted active:bg-surface2",
                                )}
                              >
                                <span
                                  className={cn(
                                    "w-7 shrink-0 text-xs font-semibold tabular-nums",
                                    free ? "text-muted" : "text-warn",
                                  )}
                                >
                                  P{n}
                                </span>
                                <span
                                  className={cn(
                                    "min-w-0 flex-1 truncate",
                                    free && "italic",
                                  )}
                                >
                                  {free ? "Open — tap to put this task here" : holder.title}
                                </span>
                                {isThis && (
                                  <span className="shrink-0 text-[11px] font-semibold">
                                    This task
                                  </span>
                                )}
                                {!free && !isThis && holder.status === "done" && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-success" />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                    </div>

                    <p className="mt-4 text-xs uppercase tracking-wider text-muted">
                      Set status
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {options.map((status) => {
                        const current = status === card.item.status;
                        return (
                          <button
                            key={status}
                            type="button"
                            disabled={busy}
                            onClick={() => void record(status)}
                            className={cn(
                              "flex h-14 flex-col items-start justify-center gap-0.5 rounded-xl px-4 text-left text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50",
                              STATUS_CLASSES[status],
                              current && "ring-2 ring-accent",
                            )}
                          >
                            <span>
                              {statusLabel(status, card.item.section)}
                            </span>
                            {current && (
                              <span className="text-[11px] font-normal opacity-70">
                                Current
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        size="lg"
                        disabled={busy}
                        onClick={() => void record("archive")}
                        className="h-12 text-base"
                      >
                        <Archive className="mr-2 h-5 w-5" />
                        Archive
                      </Button>
                      <Button
                        variant="ghost"
                        size="lg"
                        disabled={busy}
                        onClick={() => void record("skip")}
                        className="h-12 text-base"
                      >
                        <SkipForward className="mr-2 h-5 w-5" />
                        Skip
                      </Button>
                    </div>
                  </>
                ) : null}
              </div>

              <footer className="flex items-center justify-between gap-2 border-t border-line px-4 py-3">
                {view === "shortlist" ? (
                  <>
                    <span className="text-[11px] tabular-nums text-muted">
                      {pickedCount} priorit{pickedCount === 1 ? "y" : "ies"}
                      {cutCount > 0 && ` · ${cutCount} cut`}
                    </span>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void applyCut()}
                    >
                      Set priorities
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void undo()}
                      disabled={busy || decisions.length === 0}
                      aria-label="Undo last decision"
                    >
                      <Undo2 className="mr-1 h-4 w-4" />
                      Undo
                    </Button>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] tabular-nums text-muted">
                        {tally.updated} updated
                        {tally.archived > 0 && ` · ${tally.archived} archived`}
                        {tally.prioritised > 0 &&
                          ` · ${tally.prioritised} ranked`}{" "}
                        · {tally.skipped} skipped
                      </span>
                      <Button size="sm" onClick={finishPass} disabled={busy}>
                        {atEnd ? "Done" : "Finish"}
                        {!atEnd && <ChevronRight className="ml-1 h-4 w-4" />}
                      </Button>
                    </div>
                  </>
                )}
              </footer>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
