import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import type { GymDB } from "../db";
import type {
  CardioSessionRow,
  CategoryRow,
  DailyHabitRow,
  DrivingAttemptRow,
  ExerciseRow,
  FoodEntryRow,
  FoodGoalRow,
  FrenchAttemptRow,
  MarketNoteRow,
  MetActivityRow,
  ForecastRow,
  ReadingItemRow,
  SetRow,
  ShareTradeRow,
  SmokingLogRow,
  PLogRow,
  ExpenseRow,
  StockRow,
  TipRow,
  TdlCategoryRow,
  TdlDayRow,
  TdlItemRow,
  TimeAllocationRow,
  TimeTaskRow,
} from "../database.types";
import type { Client, Logger, SyncTable } from "./types";
import { DEXIE_TABLE, SYNC_TABLES } from "./types";

type AnyRow =
  | SetRow
  | ExerciseRow
  | CategoryRow
  | MetActivityRow
  | CardioSessionRow
  | TdlItemRow
  | TdlDayRow
  | TdlCategoryRow
  | TimeTaskRow
  | TimeAllocationRow
  | ShareTradeRow
  | StockRow
  | ForecastRow
  | FrenchAttemptRow
  | DrivingAttemptRow
  | ReadingItemRow
  | TipRow
  | MarketNoteRow
  | SmokingLogRow
  | PLogRow
  | ExpenseRow
  | DailyHabitRow
  | FoodEntryRow
  | FoodGoalRow;

export interface MergeResult {
  applied: boolean;
  reason: "applied" | "skipped-equal" | "skipped-stale" | "deleted";
}

function pkOf(table: SyncTable, row: AnyRow): string {
  return table === "tdl_days"
    ? (row as TdlDayRow).snapshot_date
    : (row as { id: string }).id;
}

export async function mergeRemote(
  db: GymDB,
  table: SyncTable,
  remote: AnyRow,
): Promise<MergeResult> {
  const t = db.table(DEXIE_TABLE[table]);
  const key = pkOf(table, remote);
  const local = (await t.get(key)) as AnyRow | undefined;

  if (!local) {
    await t.put({ ...remote, sync_status: "synced" });
    return { applied: true, reason: "applied" };
  }

  if (remote.updated_at === local.updated_at) {
    return { applied: false, reason: "skipped-equal" };
  }

  if (remote.updated_at > local.updated_at) {
    await t.put({ ...remote, sync_status: "synced" });
    return { applied: true, reason: "applied" };
  }

  if (table !== "tdl_days") {
    await db.conflicts.add({
      id: crypto.randomUUID(),
      table_name: table,
      row_id: key,
      local_row: local,
      remote_row: remote,
      resolved_to: "local",
      created_at: new Date().toISOString(),
    });
  }
  return { applied: false, reason: "skipped-stale" };
}

export interface RealtimeDeps {
  client: Client;
  db: GymDB;
  log?: Logger;
}

export function createRealtime({ client, db, log }: RealtimeDeps) {
  const channels: RealtimeChannel[] = [];
  let generation = 0;

  function start(onApplied?: (table: SyncTable) => void) {
    // supabase-js hands back an existing channel when the topic matches, and a
    // stop() racing a restart may not have finished removing the old one — adding
    // callbacks to that already-subscribed channel throws. A fresh topic per start
    // sidesteps it.
    generation += 1;
    for (const table of SYNC_TABLES) {
      const ch = client
        .channel(`sync:${table}:${generation}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table },
          (payload: RealtimePostgresChangesPayload<AnyRow>) => {
            const next =
              payload.eventType === "DELETE" ? (payload.old as AnyRow) : (payload.new as AnyRow);
            if (!next) return;
            const key = pkOf(table, next);
            if (!key) return;
            if (payload.eventType === "DELETE") {
              void db
                .table(DEXIE_TABLE[table])
                .delete(key)
                .then(() => onApplied?.(table));
              return;
            }
            void mergeRemote(db, table, next).then((r) => {
              if (r.applied) onApplied?.(table);
            });
          },
        )
        .subscribe((status) => {
          log?.(`realtime ${table}: ${status}`);
        });
      channels.push(ch);
    }
  }

  async function stop() {
    await Promise.all(channels.map((ch) => client.removeChannel(ch)));
    channels.length = 0;
  }

  return { start, stop };
}

export type Realtime = ReturnType<typeof createRealtime>;
