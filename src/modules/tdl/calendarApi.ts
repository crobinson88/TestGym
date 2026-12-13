// Network edge of the Google Calendar planner, shared by Add Calendar and the
// photo flow's plan step. Both calls multiplex onto /api/fireflies-import
// (action discriminator) to stay within the Hobby-plan 12-function budget.
import { MINUTES_PER_DAY, type BusyInterval } from "./calendar";

// The device's IANA zone, so events land at the wall-clock time the user sees.
export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  } catch {
    return "America/New_York";
  }
}

// The UTC window from local midnight of `date` to local midnight `days` days
// later, built from the browser's own clock so the offset is right for each day.
export function spanWindowUtc(date: string, days: number): { timeMin: string; timeMax: string } {
  const [y, m, d] = date.split("-").map(Number);
  return {
    timeMin: new Date(y, m - 1, d, 0, 0, 0, 0).toISOString(),
    timeMax: new Date(y, m - 1, d + days, 0, 0, 0, 0).toISOString(),
  };
}

// An instant as schedule minutes — whole local days since `date` × 1440 plus
// the local wall-clock minute — so DST changes inside the span don't skew later
// days by an hour.
function scheduleMinutesOf(instant: Date, date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const dayIndex = Math.round(
    (Date.UTC(instant.getFullYear(), instant.getMonth(), instant.getDate()) -
      Date.UTC(y, m - 1, d)) /
      86_400_000,
  );
  return dayIndex * MINUTES_PER_DAY + instant.getHours() * 60 + instant.getMinutes();
}

// Convert Google's UTC busy periods into schedule minutes of `date`, clamped to
// the span, so the pure scheduler can slot around them.
export function toBusyMinutes(
  periods: readonly { start: string; end: string }[],
  date: string,
  days: number,
): BusyInterval[] {
  const clamp = (n: number) => Math.max(0, Math.min(days * MINUTES_PER_DAY, n));
  return periods
    .map((p) => ({
      start: clamp(scheduleMinutesOf(new Date(p.start), date)),
      end: clamp(scheduleMinutesOf(new Date(p.end), date)),
    }))
    // Drop empty blocks and all-day markers (midnight to midnight, one day or
    // several), which would otherwise shove every task off the day.
    .filter(
      (b) =>
        b.end > b.start &&
        !(b.start % MINUTES_PER_DAY === 0 && b.end - b.start >= MINUTES_PER_DAY),
    );
}

// The busy time already on the calendar across `days` days from `date`.
export async function fetchCalendarBusy(
  token: string,
  date: string,
  days: number,
): Promise<BusyInterval[]> {
  const { timeMin, timeMax } = spanWindowUtc(date, days);
  const res = await fetch("/api/fireflies-import", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "calendar-busy", timeZone: localTimeZone(), timeMin, timeMax }),
  });
  const b = (await res.json().catch(() => null)) as
    | { busy?: { start: string; end: string }[]; error?: string }
    | null;
  if (!res.ok || !b?.busy) throw new Error(b?.error ?? `Failed (${res.status})`);
  return toBusyMinutes(b.busy, date, days);
}

export interface CalendarEventInput {
  title: string;
  description: string;
  // Naive local wall-clock strings; paired with the device's zone server-side.
  startDateTime: string;
  endDateTime: string;
}

export interface CalendarSyncResult {
  created: number;
  failed: number;
  error: string | null;
}

export async function createCalendarEvents(
  token: string,
  events: readonly CalendarEventInput[],
): Promise<CalendarSyncResult> {
  const res = await fetch("/api/fireflies-import", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "calendar-sync", timeZone: localTimeZone(), events }),
  });
  const body = (await res.json().catch(() => null)) as
    | { ok?: boolean; created?: number; failed?: number; error?: string }
    | null;
  if (!res.ok || !body) throw new Error(body?.error ?? `Sync failed (${res.status})`);
  return { created: body.created ?? 0, failed: body.failed ?? 0, error: body.error ?? null };
}
