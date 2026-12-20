import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Eraser, Pencil, Plus, Settings, Trash2, X } from "lucide-react";
import { PageHeader, IconButton } from "@/components/ui/PageHeader";
import { DayNav } from "@/components/ui/DayNav";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";
import { addDays, todayIsoDate } from "@/lib/utils";
import {
  formatHours,
  hoursOnDate,
  slotEndLabel,
  SLOTS_PER_DAY,
  TASK_PALETTE,
  taskHoursOnDate,
  workHoursInRange,
  workHoursOnDate,
} from "@/lib/time";
import {
  clearAllocation,
  countAllocationsForTask,
  createTimeTask,
  deleteTimeTaskCascade,
  setAllocation,
  toggleOrAssignAllocation,
  updateTimeTask,
  useAllocationsForDate,
  useAllocationsInRange,
  useTimeTasks,
} from "@/lib/timeHooks";
import type { LocalTimeTask } from "@/lib/db";

const SLOT_INDICES = Array.from({ length: SLOTS_PER_DAY }, (_, i) => i);

export function TimeTracking() {
  const [date, setDate] = useState<string>(todayIsoDate());
  const [taskId, setTaskId] = useState<string>("");
  const [warning, setWarning] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);

  const tasks = useTimeTasks();
  const allocsToday = useAllocationsForDate(date);
  const yesterday = addDays(date, -1);
  const weekStart = addDays(date, -6);
  const weekAllocs = useAllocationsInRange(weekStart, date);
  const yesterdayAllocs = useAllocationsForDate(yesterday);

  const tasksById = useMemo(() => {
    const m = new Map<string, LocalTimeTask>();
    for (const t of tasks ?? []) m.set(t.id, t);
    return m;
  }, [tasks]);

  const allocByslot = useMemo(() => {
    const m = new Map<number, string>();
    for (const a of allocsToday ?? []) m.set(a.slot, a.task_id);
    return m;
  }, [allocsToday]);

  const total = hoursOnDate(allocsToday ?? [], date);
  const workSubTotal = workHoursOnDate(allocsToday ?? [], tasksById, date);
  const typeSubTotal = taskHoursOnDate(allocsToday ?? [], taskId || null, date);
  const yesterdayWork = workHoursOnDate(yesterdayAllocs ?? [], tasksById, yesterday);
  const sevenDayWork = workHoursInRange(weekAllocs ?? [], tasksById, weekStart, date);

  async function onSlotClick(slot: number) {
    const current = allocByslot.get(slot);
    if (!taskId) {
      if (current) {
        await clearAllocation(date, slot);
        setWarning(null);
        return;
      }
      setWarning("Pick a task first to allocate this slot.");
      window.setTimeout(() => setWarning(null), 2000);
      return;
    }
    setWarning(null);
    if (current && current === taskId) {
      await clearAllocation(date, slot);
      return;
    }
    if (current && current !== taskId) {
      await setAllocation(date, slot, taskId);
      return;
    }
    await toggleOrAssignAllocation(date, slot, taskId);
  }

  async function paintSlot(slot: number, mode: "assign" | "clear") {
    const current = allocByslot.get(slot);
    if (mode === "assign" && taskId && current !== taskId) await setAllocation(date, slot, taskId);
    if (mode === "clear" && current) await clearAllocation(date, slot);
  }

  const paint = usePaint({
    modeFor: (slot) => {
      const current = allocByslot.get(slot);
      if (taskId) return current === taskId ? "clear" : "assign";
      return current ? "clear" : null;
    },
    apply: (slot, mode) => void paintSlot(slot, mode),
  });

  const selected = taskId ? tasksById.get(taskId) : undefined;

  return (
    <div className="pb-12">
      <PageHeader
        title="Time"
        subtitle="15-minute slots · tap or drag to paint"
        actions={
          <IconButton label="Manage tasks" onClick={() => setManageOpen(true)}>
            <Settings className="h-5 w-5" />
          </IconButton>
        }
      />

      <div className="space-y-3 px-4">
        <DayNav value={date} onChange={(d) => setDate(d || todayIsoDate())} />

        <Summary
          total={total}
          work={workSubTotal}
          type={typeSubTotal}
          yesterday={yesterdayWork}
          sevenDay={sevenDayWork}
          selectedTaskName={selected?.name ?? null}
        />

        <div className="sticky top-0 z-10 -mx-4 bg-bg/95 px-4 py-2 backdrop-blur">
          <ChipRow label="Brush">
            <Chip active={!taskId} onClick={() => setTaskId("")} icon={<Eraser className="h-4 w-4" />}>
              Erase
            </Chip>
            {(tasks ?? []).map((t) => (
              <Chip
                key={t.id}
                active={taskId === t.id}
                onClick={() => setTaskId(t.id)}
                icon={<span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: t.color }} aria-hidden />}
              >
                {t.name}
                {t.is_work && <span className="text-xs text-muted">work</span>}
              </Chip>
            ))}
            {(tasks ?? []).length === 0 && (
              <Chip onClick={() => setManageOpen(true)} icon={<Plus className="h-4 w-4" />}>
                Add a task
              </Chip>
            )}
          </ChipRow>
          {warning && (
            <div role="alert" className="mt-2 rounded-lg bg-warn/15 px-3 py-2 text-sm text-warn">
              {warning}
            </div>
          )}
        </div>

        <div ref={paint.gridRef} className="grid grid-cols-4 gap-2 select-none">
          {SLOT_INDICES.map((slot) => {
            const assigned = allocByslot.get(slot);
            const task = assigned ? tasksById.get(assigned) : undefined;
            const color = task?.color;
            return (
              <button
                key={slot}
                data-slot={slot}
                onClick={() => {
                  if (paint.consumeClick()) return;
                  void onSlotClick(slot);
                }}
                onPointerDown={(e) => paint.onPointerDown(e, slot)}
                style={
                  color
                    ? {
                        backgroundColor: color,
                        borderColor: color,
                        color: "#0a0a0a",
                      }
                    : undefined
                }
                className={cn(
                  "h-11 rounded-full border tabular-nums text-sm font-medium transition active:scale-[0.97]",
                  color
                    ? "shadow-sm"
                    : "border-line bg-surface2 text-text hover:bg-surface2/80",
                )}
                aria-pressed={Boolean(assigned)}
                aria-label={`${slotEndLabel(slot)}${task ? ` — ${task.name}` : ""}`}
              >
                {slotEndLabel(slot)}
              </button>
            );
          })}
        </div>
      </div>

      {manageOpen && (
        <ManageTasksModal
          tasks={tasks ?? []}
          onClose={() => setManageOpen(false)}
          onTaskDeleted={(id) => {
            if (taskId === id) setTaskId("");
          }}
        />
      )}
    </div>
  );
}

// Drag to paint: a mouse paints from the first press; a finger has to hold a
// beat first (TOUCH_HOLD_MS) so an ordinary swipe still scrolls the page. The
// first slot decides the stroke — assign the brush, or clear when it already
// wears it — and every slot crossed gets the same, once.
const TOUCH_HOLD_MS = 250;
const TOUCH_SLOP_PX = 8;

function usePaint({
  modeFor,
  apply,
}: {
  modeFor: (slot: number) => "assign" | "clear" | null;
  apply: (slot: number, mode: "assign" | "clear") => void;
}) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const stroke = useRef<{ mode: "assign" | "clear"; first: number; painted: boolean; done: Set<number> } | null>(null);
  const suppressClick = useRef(false);
  const pending = useRef<{ timer: number; x: number; y: number } | null>(null);
  const latest = useRef({ modeFor, apply });
  latest.current = { modeFor, apply };

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const slotAt = (x: number, y: number): number | null => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]");
      return el && grid.contains(el) ? Number(el.dataset.slot) : null;
    };
    const visit = (x: number, y: number) => {
      const st = stroke.current;
      if (!st) return;
      const slot = slotAt(x, y);
      if (slot == null || st.done.has(slot)) return;
      if (!st.painted) {
        // Leaving the first slot turns the press into a stroke, so it is
        // painted too (the click that would have done it never comes).
        st.painted = true;
        latest.current.apply(st.first, st.mode);
      }
      st.done.add(slot);
      latest.current.apply(slot, st.mode);
    };
    const onMove = (e: PointerEvent) => {
      if (pending.current && Math.hypot(e.clientX - pending.current.x, e.clientY - pending.current.y) > TOUCH_SLOP_PX) {
        window.clearTimeout(pending.current.timer);
        pending.current = null;
      }
      if (stroke.current) visit(e.clientX, e.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (stroke.current) e.preventDefault();
    };
    const end = () => {
      if (pending.current) window.clearTimeout(pending.current.timer);
      pending.current = null;
      if (stroke.current?.painted) suppressClick.current = true;
      stroke.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    grid.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      grid.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  function begin(slot: number) {
    const mode = latest.current.modeFor(slot);
    if (!mode) return;
    // The first slot is left to the click handler (a plain tap), so a press
    // that never moves behaves exactly like a tap.
    stroke.current = { mode, first: slot, painted: false, done: new Set([slot]) };
  }

  function onPointerDown(e: React.PointerEvent, slot: number) {
    if (e.button !== 0) return;
    suppressClick.current = false;
    if (e.pointerType === "mouse") {
      begin(slot);
      return;
    }
    const timer = window.setTimeout(() => {
      pending.current = null;
      begin(slot);
      const st = stroke.current;
      if (st) {
        // A held finger has committed to painting: paint its own slot now and
        // swallow the click the lift would send.
        st.painted = true;
        latest.current.apply(slot, st.mode);
        suppressClick.current = true;
        navigator.vibrate?.(10);
      }
    }, TOUCH_HOLD_MS);
    pending.current = { timer, x: e.clientX, y: e.clientY };
  }

  // The click that ends a stroke has already been painted.
  function consumeClick(): boolean {
    if (!suppressClick.current) return false;
    suppressClick.current = false;
    return true;
  }

  return { gridRef, onPointerDown, consumeClick };
}

function Summary({
  total,
  work,
  type,
  yesterday,
  sevenDay,
  selectedTaskName,
}: {
  total: number;
  work: number;
  type: number;
  yesterday: number;
  sevenDay: number;
  selectedTaskName: string | null;
}) {
  const figures = [
    { label: "Work", hours: work },
    { label: selectedTaskName ?? "Brush task", hours: selectedTaskName ? type : null },
    { label: "Yesterday work", hours: yesterday },
    { label: "7-day work", hours: sevenDay },
  ];
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted">Total logged</span>
        <span className="text-3xl font-bold tabular-nums">{formatHours(total)} h</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3">
        {figures.map((f) => (
          <div key={f.label} className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm text-muted">{f.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{f.hours == null ? "—" : `${formatHours(f.hours)} h`}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ManageTasksModal({
  tasks,
  onClose,
  onTaskDeleted,
}: {
  tasks: readonly LocalTimeTask[];
  onClose: () => void;
  onTaskDeleted: (id: string) => void;
}) {
  const [newName, setNewName] = useState("");
  const [newIsWork, setNewIsWork] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; count: number } | null>(
    null,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [colorEditId, setColorEditId] = useState<string | null>(null);

  async function onAdd() {
    const name = newName.trim();
    if (!name) {
      setError("Name required");
      return;
    }
    if (tasks.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      setError("A task with that name already exists");
      return;
    }
    setError(null);
    await createTimeTask({ name, isWork: newIsWork });
    setNewName("");
    setNewIsWork(true);
  }

  async function onAskDelete(id: string) {
    const count = await countAllocationsForTask(id);
    setConfirmDelete({ id, count });
  }

  async function onConfirmDelete() {
    if (!confirmDelete) return;
    const id = confirmDelete.id;
    setConfirmDelete(null);
    await deleteTimeTaskCascade(id);
    onTaskDeleted(id);
  }

  function startEdit(t: LocalTimeTask) {
    setEditingId(t.id);
    setEditName(t.name);
  }

  async function saveEdit(id: string) {
    const name = editName.trim();
    if (!name) {
      setEditingId(null);
      return;
    }
    await updateTimeTask(id, { name });
    setEditingId(null);
  }

  return (
    <div
      role="dialog"
      aria-modal
      aria-label="Manage tasks"
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/70 p-2 sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-lg font-semibold">Manage tasks</h2>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface2"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-3 p-4">
          <div className="rounded-xl border border-line bg-surface2 p-3">
            <div className="text-xs uppercase tracking-wide text-muted">New task</div>
            <div className="mt-2 flex items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Task name"
                className="flex-1"
              />
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={newIsWork}
                  onChange={(e) => setNewIsWork(e.target.checked)}
                  className="h-5 w-5 accent-accent"
                />
                Work
              </label>
              <Button size="sm" onClick={onAdd}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
            {error && <div className="mt-2 text-sm text-danger">{error}</div>}
          </div>

          <ul className="max-h-[50vh] divide-y divide-line/50 overflow-y-auto rounded-xl border border-line">
            {tasks.length === 0 && (
              <li className="p-4 text-center text-sm text-muted">No tasks yet. Add one above.</li>
            )}
            {tasks.map((t) => (
              <li key={t.id} className="px-3 py-3">
                <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setColorEditId((cur) => (cur === t.id ? null : t.id))
                  }
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-surface2"
                  aria-label={`Change colour for ${t.name}`}
                  aria-expanded={colorEditId === t.id}
                >
                  <span
                    className="inline-block h-4 w-4 rounded-full ring-1 ring-black/20"
                    style={{ backgroundColor: t.color }}
                    aria-hidden
                  />
                </button>
                {editingId === t.id ? (
                  <Input
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={() => saveEdit(t.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveEdit(t.id);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    className="flex-1"
                  />
                ) : (
                  <button
                    onClick={() => startEdit(t)}
                    className="flex-1 truncate text-left text-base text-text"
                  >
                    {t.name}
                  </button>
                )}
                <label className="flex items-center gap-1 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={t.is_work}
                    onChange={(e) =>
                      void updateTimeTask(t.id, { is_work: e.target.checked })
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  Work
                </label>
                {editingId !== t.id && (
                  <button
                    onClick={() => startEdit(t)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface2"
                    aria-label={`Rename ${t.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => onAskDelete(t.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface2 hover:text-danger"
                  aria-label={`Delete ${t.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                </div>
                {colorEditId === t.id && (
                  <div className="mt-3 flex flex-wrap gap-2 pl-11">
                    {TASK_PALETTE.map((c) => {
                      const selected = t.color.toLowerCase() === c.toLowerCase();
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            if (!selected) void updateTimeTask(t.id, { color: c });
                            setColorEditId(null);
                          }}
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-full ring-1 ring-black/20 transition active:scale-95",
                            selected && "ring-2 ring-text",
                          )}
                          style={{ backgroundColor: c }}
                          aria-label={`Set colour ${c}`}
                          aria-pressed={selected}
                        >
                          {selected && <Check className="h-4 w-4 text-black/70" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {confirmDelete && (
        <div
          role="alertdialog"
          aria-modal
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-line bg-surface p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold">Delete task?</h3>
            <p className="mt-2 text-sm text-muted">
              {confirmDelete.count === 0
                ? "This task has no allocations."
                : `This will also remove ${confirmDelete.count} allocation${
                    confirmDelete.count === 1 ? "" : "s"
                  } on every date.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={onConfirmDelete}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
