import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarPlus,
  Camera,
  CheckCheck,
  Clock,
  Archive,
  Download,
  History,
  ListChecks,
  MailQuestion,
  MoonStar,
  RotateCcw,
  SlidersHorizontal,
  Tags,
  ThumbsDown,
} from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { cn, todayIsoDate } from "@/lib/utils";
import type { LocalTdlItem } from "../types";
import type { SectionConfig } from "../sections";
import { CalendarSyncButton } from "./CalendarSyncButton";
import { CloseOutWeekButton } from "./CloseOutWeekButton";
import { EmailReviewButton } from "./EmailReviewButton";
import { ImportMeetingsButton } from "./ImportMeetingsButton";
import { PhotoTasksButton } from "./PhotoTasksButton";
import { ResetStatusesButton } from "./ResetStatusesButton";
import { RollForwardButton } from "./RollForwardButton";
import { SuggestReluctantButton } from "./SuggestReluctantButton";
import { SuggestSnoozeButton } from "./SuggestSnoozeButton";
import { StatusPassButton } from "./StatusPassButton";
import { TriageButton } from "./TriageButton";
import type { RenderTrigger } from "./toolTrigger";

// Every planning tool for the day in one sheet, grouped by what it does. The
// tools keep their own modals (portalled above the sheet), so closing one
// lands back here.
export function PlanMyDaySheet({
  open,
  onClose,
  snapshot_date,
  items,
  categories,
  completedThisWeek,
}: {
  open: boolean;
  onClose: () => void;
  snapshot_date: string;
  items: LocalTdlItem[];
  categories: SectionConfig[];
  completedThisWeek: number;
}) {
  const isToday = snapshot_date === todayIsoDate();
  const row =
    (icon: ReactNode, detail: string): RenderTrigger =>
    ({ onClick, label, count, disabled, busy }) => (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface2/60 active:bg-surface2 disabled:opacity-40"
      >
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface2 text-accent", busy && "animate-pulse")}>
          {icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-base font-semibold">{label}</span>
          <span className="truncate text-sm text-muted">{detail}</span>
        </span>
        {count !== undefined && count > 0 && (
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-sm font-semibold tabular-nums text-accent">{count}</span>
        )}
      </button>
    );
  const i = "h-5 w-5";

  return (
    <Sheet open={open} onClose={onClose} title="Plan my day" subtitle="Bring work in, shape the day, then review it">
      <div className="space-y-4 px-4">
        <Group title="Bring in">
          <PhotoTasksButton snapshot_date={snapshot_date} items={items} renderTrigger={row(<Camera className={i} />, "Photograph a paper list")} />
          {isToday && <EmailReviewButton snapshot_date={snapshot_date} renderTrigger={row(<MailQuestion className={i} />, "Turn emails into tasks")} />}
          {isToday && <ImportMeetingsButton renderTrigger={row(<Download className={i} />, "Action items from meetings")} />}
        </Group>
        <Group title="Shape">
          <CalendarSyncButton
            snapshot_date={snapshot_date}
            items={items}
            categories={categories}
            renderTrigger={row(<CalendarPlus className={i} />, "Time-block tasks on Google Calendar")}
          />
          <RollForwardButton toDate={snapshot_date} renderTrigger={row(<ArrowRight className={i} />, "Pull tasks in from an earlier day")} />
        </Group>
        <Group title="Review">
          <TriageButton snapshot_date={snapshot_date} items={items} renderTrigger={row(<ListChecks className={i} />, "Keep, archive, delete or snooze, one at a time")} />
          <StatusPassButton snapshot_date={snapshot_date} items={items} renderTrigger={row(<SlidersHorizontal className={i} />, "Set each task's status and pick today's ten")} />
          <SuggestSnoozeButton snapshot_date={snapshot_date} items={items} renderTrigger={row(<MoonStar className={i} />, "Stalled tasks to push back")} />
          <SuggestReluctantButton snapshot_date={snapshot_date} items={items} renderTrigger={row(<ThumbsDown className={i} />, "Flag what you're avoiding")} />
          <CloseOutWeekButton snapshot_date={snapshot_date} renderTrigger={row(<CheckCheck className={i} />, "Log this week's finished work")} />
          <ResetStatusesButton snapshot_date={snapshot_date} items={items} renderTrigger={row(<RotateCcw className={i} />, "Set every task back to Open")} />
        </Group>
        <div>
          <h3 className="pb-2 text-xs font-semibold uppercase tracking-wider text-muted">Lists</h3>
          <div className="flex flex-wrap gap-2">
            <LinkChip to="/tdl/snoozed" icon={<Clock className="h-4 w-4" />} label="Snoozed" />
            <LinkChip
              to="/tdl/completed"
              icon={<CheckCheck className="h-4 w-4" />}
              label="Completed"
              count={completedThisWeek > 0 ? completedThisWeek : undefined}
            />
            <LinkChip to="/tdl/archive" icon={<Archive className="h-4 w-4" />} label="Archive" />
            <LinkChip to="/tdl/history" icon={<History className="h-4 w-4" />} label="History" />
            <LinkChip to="/tdl/categories" icon={<Tags className="h-4 w-4" />} label="Categories" />
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="pb-2 text-xs font-semibold uppercase tracking-wider text-muted">{title}</h3>
      <div className="overflow-hidden rounded-2xl border border-line bg-surface [&>*+*]:border-t [&>*+*]:border-line [&_.text-xs]:px-4">
        {children}
      </div>
    </section>
  );
}

function LinkChip({ to, icon, label, count }: { to: string; icon: ReactNode; label: string; count?: number }) {
  return (
    <Link
      to={to}
      className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-medium transition hover:bg-surface2"
    >
      {icon}
      {label}
      {count !== undefined && <span className="text-xs font-semibold tabular-nums text-success">{count}</span>}
    </Link>
  );
}
