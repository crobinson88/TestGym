import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CalendarPlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { addDays } from "@/lib/utils";
import {
  DEFAULT_END_MINUTES,
  DEFAULT_START_MINUTES,
  MINUTES_PER_DAY,
  SPAN_DAY_OPTIONS,
  applyCandidateOrder,
  busyForDay,
  dayOffsetOf,
  minutesToTime,
  parseTimeToMinutes,
  prettyDayLabel,
  prettyMinutes,
  reorderByStep,
  reorderForDrop,
  scheduleDayOffsets,
  scheduleEvents,
  type BusyInterval,
  type CalendarCandidate,
  type ScheduledEvent,
} from "../calendar";
import { fetchCalendarBusy } from "../calendarApi";
import { photoMinutesLabel } from "../photoTasks";
import { DayTimeline } from "./DayTimeline";

// The photo flow's last step: the tasks just reviewed, laid onto the day around
// what's already in Google Calendar, so you can see where they fit before
// anything is written. Drag a block to reorder; whatever can't finish before
// the end time is flagged rather than booked into the evening.
export function PhotoPlanStep({
  snapshot_date,
  token,
  online,
  candidates,
  saving,
  error,
  onBack,
  onConfirm,
}: {
  snapshot_date: string;
  token: string;
  online: boolean;
  candidates: CalendarCandidate[];
  saving: boolean;
  error: string | null;
  onBack: () => void;
  // The blocks to book, or null to add the tasks without booking.
  onConfirm: (events: ScheduledEvent[] | null) => void;
}) {
  const [startTime, setStartTime] = useState(minutesToTime(DEFAULT_START_MINUTES));
  const [endTime, setEndTime] = useState(minutesToTime(DEFAULT_END_MINUTES));
  const [spanDays, setSpanDays] = useState(1);
  const [skipWeekends, setSkipWeekends] = useState(true);
  const [viewOffset, setViewOffset] = useState(0);
  const [order, setOrder] = useState<string[] | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<BusyInterval[]>([]);
  const [busyLoading, setBusyLoading] = useState(false);
  const [busyError, setBusyError] = useState<string | null>(null);

  const startMinutes = parseTimeToMinutes(startTime) ?? DEFAULT_START_MINUTES;
  const endMinutes = parseTimeToMinutes(endTime) ?? DEFAULT_END_MINUTES;
  const windowInvalid = endMinutes <= startMinutes;

  const dayOffsets = useMemo(
    () => scheduleDayOffsets(snapshot_date, spanDays, skipWeekends),
    [snapshot_date, spanDays, skipWeekends],
  );
  const multiDay = dayOffsets.length > 1;
  const spanLength = dayOffsets[dayOffsets.length - 1] + 1;
  const activeOffset = dayOffsets.includes(viewOffset) ? viewOffset : 0;
  const dayBase = activeOffset * MINUTES_PER_DAY;

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    setBusyLoading(true);
    setBusyError(null);
    fetchCalendarBusy(token, snapshot_date, spanLength)
      .then((b) => {
        if (!cancelled) setBusy(b);
      })
      .catch((e) => {
        if (cancelled) return;
        setBusy([]);
        setBusyError(e instanceof Error ? e.message : "Couldn't read your calendar");
      })
      .finally(() => {
        if (!cancelled) setBusyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [online, token, snapshot_date, spanLength]);

  const ordered = useMemo(() => applyCandidateOrder(candidates, order), [candidates, order]);
  const scheduled = useMemo(
    () =>
      windowInvalid
        ? []
        : scheduleEvents(ordered, {
            date: snapshot_date,
            startMinutes,
            endMinutes,
            days: dayOffsets,
            busy,
          }),
    [ordered, snapshot_date, startMinutes, endMinutes, dayOffsets, busy, windowInvalid],
  );
  const placedIds = useMemo(() => new Set(scheduled.map((e) => e.id)), [scheduled]);
  const overflow = ordered.filter((c) => !placedIds.has(c.id));

  const dayEvents = useMemo(
    () =>
      scheduled
        .filter((e) => dayOffsetOf(e.startMinutes) === activeOffset)
        .map((e) => ({ ...e, startMinutes: e.startMinutes - dayBase, endMinutes: e.endMinutes - dayBase })),
    [scheduled, activeOffset, dayBase],
  );
  const dayBusy = useMemo(() => busyForDay(busy, activeOffset), [busy, activeOffset]);

  const nextSpan = SPAN_DAY_OPTIONS.find((n) => n > spanDays) ?? null;

  function moveBlock(id: string, dropStartMinutes: number) {
    setFocusedId(id);
    setOrder(
      reorderForDrop(
        ordered.map((c) => c.id),
        scheduled.filter((e) => dayOffsetOf(e.startMinutes) === activeOffset),
        id,
        dayBase + dropStartMinutes,
      ),
    );
  }

  function nudgeBlock(id: string, delta: number) {
    setFocusedId(id);
    setOrder(
      reorderByStep(
        ordered.map((c) => c.id),
        scheduled.filter((e) => dayOffsetOf(e.startMinutes) === activeOffset).map((e) => e.id),
        id,
        delta,
      ),
    );
  }

  const hint = !online
    ? null
    : busyLoading
      ? "Checking your calendar…"
      : busyError
        ? "Couldn't read your calendar — blocks are laid back-to-back."
        : busy.length > 0
          ? "Slotted around your existing events. Drag a block by its handle to reorder."
          : "Your calendar is clear. Drag a block by its handle to reorder.";

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {!online ? (
          <div className="rounded-xl border border-line bg-surface2 p-4 text-sm">
            <p className="font-semibold">You're offline</p>
            <p className="mt-1 text-muted">
              Planning needs your calendar. The {candidates.length} task
              {candidates.length === 1 ? "" : "s"} can still be added now — block them later with Add
              Calendar.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[11px] uppercase tracking-wider text-muted">
                From
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 h-10 w-[7.5rem]"
                />
              </label>
              <label className="text-[11px] uppercase tracking-wider text-muted">
                Until
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="mt-1 h-10 w-[7.5rem]"
                />
              </label>
              <label className="text-[11px] uppercase tracking-wider text-muted">
                Across
                <select
                  value={spanDays}
                  onChange={(e) => setSpanDays(Number(e.target.value))}
                  className="mt-1 block h-10 rounded-lg border border-line bg-surface px-2 text-sm normal-case tracking-normal text-text outline-none focus:border-accent"
                >
                  {SPAN_DAY_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} day{n === 1 ? "" : "s"}
                    </option>
                  ))}
                </select>
              </label>
              {spanDays > 1 && (
                <label className="flex h-10 items-center gap-1.5 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={skipWeekends}
                    onChange={(e) => setSkipWeekends(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  Skip weekends
                </label>
              )}
            </div>
            {windowInvalid && (
              <p className="mt-2 text-xs text-danger">The end time has to be after the start.</p>
            )}
            {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}

            {overflow.length > 0 && !windowInvalid && (
              <div className="mt-3 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {overflow.length} won't fit before {prettyMinutes(endMinutes)}
                    </p>
                    <ul className="mt-0.5 space-y-0.5">
                      {overflow.map((c) => (
                        <li key={c.id} className="truncate">
                          {c.title} · {photoMinutesLabel(c.timeEstimateMin ?? 30)}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-warn/80">Still added to the board, just not booked.</p>
                  </div>
                  {nextSpan && (
                    <button
                      type="button"
                      onClick={() => setSpanDays(nextSpan)}
                      className="min-h-[36px] shrink-0 rounded-md border border-warn/40 px-2 font-medium hover:bg-warn/10"
                    >
                      Spread over {nextSpan} days
                    </button>
                  )}
                </div>
              </div>
            )}

            {multiDay && (
              <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                {dayOffsets.map((off) => (
                  <button
                    key={off}
                    type="button"
                    onClick={() => setViewOffset(off)}
                    className={`flex min-h-[44px] shrink-0 flex-col items-start rounded-lg border px-2.5 py-1 text-xs ${
                      off === activeOffset
                        ? "border-accent text-accent"
                        : "border-line text-muted hover:text-text"
                    }`}
                  >
                    <span className="font-medium">{prettyDayLabel(addDays(snapshot_date, off))}</span>
                    <span>
                      {scheduled.filter((e) => dayOffsetOf(e.startMinutes) === off).length} tasks
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3">
              {busyLoading ? (
                <div className="py-10 text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted" />
                </div>
              ) : dayEvents.length === 0 && dayBusy.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted">Nothing scheduled on this day.</p>
              ) : (
                <DayTimeline
                  events={dayEvents}
                  busy={dayBusy}
                  fromMinutes={startMinutes}
                  untilMinutes={windowInvalid ? null : endMinutes}
                  focusedId={focusedId}
                  onSelect={setFocusedId}
                  onMove={moveBlock}
                  onNudge={nudgeBlock}
                />
              )}
            </div>
          </>
        )}
      </div>

      <footer className="space-y-2 border-t border-line px-4 py-3">
        {error && <p className="text-xs text-danger">{error}</p>}
        {online && (
          <Button
            size="lg"
            className="h-12 w-full"
            onClick={() => onConfirm(scheduled)}
            disabled={saving || busyLoading || scheduled.length === 0}
          >
            {saving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <CalendarPlus className="mr-2 h-4 w-4" />
            )}
            {saving
              ? "Saving…"
              : `Add ${candidates.length} task${candidates.length === 1 ? "" : "s"} · book ${scheduled.length} block${scheduled.length === 1 ? "" : "s"}`}
          </Button>
        )}
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onBack} disabled={saving}>
            <ArrowLeft className="mr-1 h-4 w-4" />
            Back
          </Button>
          <Button
            variant={online ? "ghost" : "primary"}
            size="sm"
            onClick={() => onConfirm(null)}
            disabled={saving}
          >
            {online ? "Just add the tasks, don't book" : `Add ${candidates.length} task${candidates.length === 1 ? "" : "s"}`}
          </Button>
        </div>
      </footer>
    </>
  );
}
