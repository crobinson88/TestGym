import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { todayIsoDate } from "@/lib/utils";
import { HOURS_PER_SLOT } from "@/lib/time";
import { computePositions } from "@/modules/shares/types";
import { formatTotals, totalsByCurrency } from "@/modules/expenses/compute";
import { computeVocabSchedules, dueForReview } from "@/modules/french/stats";
import { dayCompletion } from "@/modules/tdl/hooks";
import type { ModuleKey } from "@/lib/modules";

function best(attempts: { total: number; correct: number; deleted_at: string | null }[]): string {
  const live = attempts.filter((a) => !a.deleted_at && a.total > 0);
  if (live.length === 0) return "Not started";
  const top = Math.max(...live.map((a) => a.correct / a.total));
  return `Best ${Math.round(top * 100)}%`;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

// One live line per module for the More grid and the desktop sidebar: what's
// waiting, or where you stand, so a tile says why it's worth opening.
export function useModuleSummaries(): Partial<Record<ModuleKey, string>> {
  return (
    useLiveQuery(async () => {
      const today = todayIsoDate();
      const live = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at);
      const [slots, sets, food, expenses, trades, french, driving, hic, reading, tdl] = await Promise.all([
        db.timeAllocations.where("date").equals(today).toArray(),
        db.sets.where("performed_at").equals(today).toArray(),
        db.food_entries.where("entry_date").equals(today).toArray(),
        db.expenses.toArray(),
        db.share_trades.toArray(),
        db.french_attempts.toArray(),
        db.driving_attempts.toArray(),
        db.hic_attempts.toArray(),
        db.reading_items.toArray(),
        db.tdl_items.where("snapshot_date").equals(today).toArray(),
      ]);
      const hours = live(slots).length * HOURS_PER_SLOT;
      const kcal = live(food).reduce((s, e) => s + Number(e.calories), 0);
      const pending = live(expenses).filter((e) => e.status === "pending");
      const holdings = computePositions(live(trades)).filter((p) => p.netShares > 0).length;
      const due = dueForReview(computeVocabSchedules(live(french)), today);
      const unread = live(reading).filter((r) => !r.is_read).length;
      const day = dayCompletion(live(tdl));
      return {
        today: "Gym, smoking, goals",
        tasks: day.total ? `${day.done} of ${day.total} done` : "Nothing today",
        time: hours ? `${hours} h today` : "Nothing logged",
        stats: "Streaks & habits",
        history: live(sets).length ? `${plural(live(sets).length, "set")} today` : "Every lift",
        food: kcal ? `${kcal.toLocaleString("en-US")} kcal today` : "Nothing logged",
        expenses: pending.length ? `${formatTotals(totalsByCurrency(pending))} to submit` : "Nothing to submit",
        split: "Scan a bill",
        shares: holdings ? plural(holdings, "holding") : "No holdings",
        french: due ? `${due} due` : "Nothing due",
        permit: best(driving),
        hic: best(hic),
        reading: unread ? `${unread} unread` : "All read",
      } satisfies Record<ModuleKey, string>;
    }, []) ?? {}
  );
}
