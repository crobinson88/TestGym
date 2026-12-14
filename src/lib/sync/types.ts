import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { GymDB } from "../db";

export type Client = SupabaseClient<Database>;

export type Logger = (msg: string, ...args: unknown[]) => void;

export interface SyncDeps {
  client: Client;
  db: GymDB;
  log?: Logger;
  now?: () => string;
  // Backoff before each retry of a failed pull; the last value repeats.
  pullRetryMs?: readonly number[];
}

export type SyncTable =
  | "sets"
  | "exercises"
  | "categories"
  | "met_activities"
  | "cardio_sessions"
  | "tdl_items"
  | "tdl_days"
  | "tdl_categories"
  | "tdl_board_lists"
  | "tdl_comments"
  | "tdl_workstreams"
  | "tdl_completions"
  | "time_tasks"
  | "time_allocations"
  | "share_trades"
  | "stocks"
  | "forecasts"
  | "french_attempts"
  | "driving_attempts"
  | "hic_attempts"
  | "reading_items"
  | "tips"
  | "market_notes"
  | "smoking_logs"
  | "p_logs"
  | "expenses"
  | "daily_habits"
  | "food_entries"
  | "food_goals";

export const SYNC_TABLES: readonly SyncTable[] = [
  "categories",
  "exercises",
  "met_activities",
  "sets",
  "cardio_sessions",
  "tdl_categories",
  "tdl_board_lists",
  "tdl_comments",
  "tdl_workstreams",
  "tdl_items",
  "tdl_days",
  "tdl_completions",
  "time_tasks",
  "time_allocations",
  "share_trades",
  "stocks",
  "forecasts",
  "french_attempts",
  "driving_attempts",
  "hic_attempts",
  "reading_items",
  "tips",
  "market_notes",
  "smoking_logs",
  "p_logs",
  "expenses",
  "daily_habits",
  "food_entries",
  "food_goals",
];

// Dexie store names match the Supabase table name for every table except the
// time-tracking pair, which uses camelCase stores. Map SyncTable -> Dexie store.
export const DEXIE_TABLE: Record<SyncTable, string> = {
  sets: "sets",
  exercises: "exercises",
  categories: "categories",
  met_activities: "met_activities",
  cardio_sessions: "cardio_sessions",
  tdl_items: "tdl_items",
  tdl_days: "tdl_days",
  tdl_categories: "tdl_categories",
  tdl_board_lists: "tdl_board_lists",
  tdl_comments: "tdl_comments",
  tdl_workstreams: "tdl_workstreams",
  tdl_completions: "tdl_completions",
  time_tasks: "timeTasks",
  time_allocations: "timeAllocations",
  share_trades: "share_trades",
  stocks: "stocks",
  forecasts: "forecasts",
  french_attempts: "french_attempts",
  driving_attempts: "driving_attempts",
  hic_attempts: "hic_attempts",
  reading_items: "reading_items",
  tips: "tips",
  market_notes: "market_notes",
  smoking_logs: "smoking_logs",
  p_logs: "p_logs",
  expenses: "expenses",
  daily_habits: "daily_habits",
  food_entries: "food_entries",
  food_goals: "food_goals",
};

export interface DrainResult {
  pushed: number;
  failed: number;
}

export interface PullResult {
  fetched: Record<SyncTable, number>;
}

export type SyncStatusEvent =
  | { kind: "idle" }
  | { kind: "pulling" }
  | { kind: "pushing"; pending: number }
  | { kind: "error"; message: string };
