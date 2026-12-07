export type WeightUnit = "lbs" | "kg";

export interface CategoryRow {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ExerciseRow {
  id: string;
  name: string;
  category_id: string;
  is_archived: boolean;
  // Flags an exercise the user judges ready to move up in weight next session.
  ready_for_increase: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SetRow {
  id: string;
  exercise_id: string;
  category_id: string;
  weight: number;
  reps: number;
  weight_unit: WeightUnit;
  performed_at: string;
  target_weight: number | null;
  target_reps: number | null;
  notes: string | null;
  volume: number | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ConflictRow {
  id: string;
  table_name: string;
  row_id: string;
  local_row: unknown;
  remote_row: unknown;
  resolved_to: "local" | "remote";
  created_at: string;
}

export type MetActivityKind = "cardio" | "lifting";

export interface MetActivityRow {
  id: string;
  name: string;
  met_value: number;
  kind: MetActivityKind;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CardioSessionRow {
  id: string;
  activity_id: string;
  performed_at: string;
  minutes: number;
  distance: number | null;
  // Calories burned, logged directly by the user (machine/watch readout). Null
  // when not logged — the food-diary balance then falls back to the MET-based
  // estimate. When set, it's the exercise burn used in the daily balance.
  calories: number | null;
  notes: string | null;
  met_value_snapshot: number;
  met_minutes: number | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// Categories are user-managed rows (see tdl_categories); a section is just the
// category `key` an item belongs to. The strings below are the seeded defaults;
// `(string & {})` keeps the literals as autocomplete hints while allowing any
// user-created key.
export type TdlSection =
  | "weekly_goals"
  | "follow_ups"
  | "product"
  | "tgm_tasks"
  | "meeting_action_items"
  | "personal_other"
  | (string & {});

export interface TdlCategoryRow {
  id: string;
  key: string;
  label: string;
  sort_order: number;
  has_due_date: boolean;
  has_time_estimate: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// Board View lanes inside one category — "Backlog", "In progress", "Done", …
// User-managed rows, one set per category (`category_key` is a
// tdl_categories.key). Only the Board layout reads them; the List layout is
// unaffected.
// Workstreams — named sub-groups inside one category (`category_key` is a
// tdl_categories.key). The List layout groups a column's items under them.
export interface TdlWorkstreamRow {
  id: string;
  category_key: string;
  label: string;
  sort_order: number;
  // Set when the workstream was sent to the Completed list: it drops out of the
  // pickers but keeps its items and its history, so it is stood down with a
  // timestamp rather than soft-deleted.
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TdlBoardListRow {
  id: string;
  category_key: string;
  label: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// A comment on a to-do card. Because a task gets a fresh tdl_items row each day
// it rolls forward, comments hang off the *chain*: `thread_id` is the root row
// of that chain (see rootItemId), so a thread stays readable on tomorrow's
// card. `item_id` is the row the comment was actually written on.
export type TdlCompletionKind = "item" | "workstream";

// One item swept up by a completed workstream, snapshotted so the entry still
// reads right after the rows themselves are archived or deleted.
export interface TdlSweptItem {
  item_id: string;
  title: string;
}

export interface TdlCompletionRow {
  id: string;
  kind: TdlCompletionKind;
  // The roll-forward chain root for an item, the workstream id for a
  // workstream. Unique among live rows, so nothing can be logged twice.
  thread_id: string;
  source_item_id: string | null;
  workstream_id: string | null;
  category_key: string | null;
  // Snapshots: the log survives the task being renamed or deleted later.
  title: string;
  completed_on: string;
  // Monday of completed_on, so weekly grouping is an index hit.
  week_start: string;
  time_estimate_min: number | null;
  swept_items: TdlSweptItem[];
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TdlCommentRow {
  id: string;
  thread_id: string;
  item_id: string;
  body: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type TdlStatus =
  | "open"
  | "worked_today"
  | "ready_for_testing"
  | "paused"
  | "done"
  | "cancelled";

// Eisenhower matrix quadrant. null = unclassified (the default). The four
// values are the urgent/important combinations:
//   do_first  = urgent & important
//   schedule  = important, not urgent
//   delegate  = urgent, not important
//   eliminate = neither urgent nor important
export type TdlQuadrant = "do_first" | "schedule" | "delegate" | "eliminate";

export interface TdlItemRow {
  id: string;
  snapshot_date: string;
  section: TdlSection;
  is_recurring: boolean;
  position: number;
  title: string;
  due_date: string | null;
  time_estimate_min: number | null;
  status: TdlStatus;
  // Priority rank: 1 (most important) … 10, or null when unranked. Ranks are
  // not unique — several items may share a number. Carried forward day to day.
  priority_rank: number | null;
  // Eisenhower matrix quadrant, or null when unclassified. Groups the item
  // within its category column. Carried forward day to day.
  eisenhower_quadrant: TdlQuadrant | null;
  is_archived: boolean;
  snoozed_until: string | null;
  // Marks an item we don't want to do but still need to. The reason why lives
  // in `reluctance_reason`, surfaced under the detail panel's description.
  is_reluctant: boolean;
  reluctance_reason: string | null;
  // Timestamp the item's status last moved off "open" to a worked/done state.
  // Drives the "last worked on" label and the row's staleness urgency. Not set
  // by the day-wide "Reset all to Open" (that only ever moves status *to* open).
  last_worked_at: string | null;
  notes: string | null;
  // Object paths in the private `share-images` bucket (tdl/ prefix). The detail
  // panel resolves them to signed URLs on demand.
  images: string[];
  // The Board View lane this card sits in (tdl_board_lists.id), or null when
  // it has never been placed — which reads as the category's first list.
  // Carried forward day to day.
  board_list_id: string | null;
  // The workstream (tdl_workstreams.id) this item is sub-grouped under inside
  // its category, or null when ungrouped. Carried forward day to day.
  workstream_id: string | null;
  origin_item_id: string | null;
  origin_snapshot_date: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TdlDayRow {
  snapshot_date: string;
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TimeTaskRow {
  id: string;
  name: string;
  color: string;
  is_work: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TimeAllocationRow {
  id: string;
  date: string;
  slot: number;
  task_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type TradeSide = "buy" | "sell";
export type TradeCurrency = "USD" | "GBP" | "EUR" | "AUD";
export type TradeModelKind = "sheet" | "file";

// A financial model attached to a trade: an uploaded spreadsheet (file, stored
// in the share-images bucket) or a linked Google Sheet (sheet).
export interface TradeModel {
  kind: TradeModelKind;
  name: string;
  url: string | null;
  path: string | null;
}

// A highlight or comment placed on a PDF document. Coordinates are normalised
// to [0..1] of the page box with a top-left origin, so they survive re-render at
// any device width. Stored on the document row so annotations are re-editable
// and a flattened copy can be regenerated from the clean base PDF.
export interface DocAnnotation {
  id: string;
  page: number; // 1-based
  type: "highlight" | "comment";
  // Highlighted region; a comment uses the single point in `x`/`y`.
  rect?: { x: number; y: number; w: number; h: number };
  x?: number;
  y?: number;
  color?: string; // hex, highlights only
  text?: string; // comment body
  addedAt: string;
  addedBy: string | null;
}

export interface StockDocument {
  path: string;
  name: string;
  mediaType: string;
  addedAt: string;
  addedBy: string | null;
  // Annotation support (additive — older rows omit these).
  // `path` always points at the clean base PDF; `annotations` is the editable
  // overlay; `flatPath` is a flattened copy with the marks burned in (portable,
  // opens in any viewer). Re-editing re-flattens from the base, never the flat.
  annotations?: DocAnnotation[];
  flatPath?: string;
  // Provenance of an annotated copy: the original library doc path, or
  // `ir:<url>` when the source was a remote investor-relations filing.
  annotatedFrom?: string;
}

export interface StockLink {
  url: string;
  addedAt: string;
  addedBy: string | null;
}

export interface StockRow {
  id: string;
  ticker: string;
  name: string | null;
  notes: string | null;
  links: StockLink[];
  documents: StockDocument[];
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ShareTradeRow {
  id: string;
  ticker: string;
  side: TradeSide;
  quantity: number;
  price: number;
  currency: TradeCurrency;
  traded_at: string;
  notes: string | null;
  target_price: number | null;
  target_date: string | null;
  links: string[];
  images: string[];
  models: TradeModel[];
  // An opening/existing holding recorded after the fact, not a logged buy
  // decision. Rolls into position math but is hidden from the trade log.
  is_opening: boolean;
  total: number | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// A standalone price forecast, not tied to a buy/sell. `base_price` is the
// reference price when the call was made; implied CAGR is derived client-side
// from base -> target over made_on -> target_date.
export interface ForecastRow {
  id: string;
  ticker: string;
  base_price: number;
  target_price: number;
  target_date: string;
  made_on: string;
  currency: TradeCurrency;
  notes: string | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type FrenchTestKind = "vocab" | "rules" | "conjug" | "listening" | "pronun" | "speak";

// One question's outcome inside a completed test, kept so the stats view can
// surface which items were missed without re-deriving them.
export interface FrenchAttemptDetail {
  questionId: string;
  prompt: string;
  correct: boolean;
}

// One completed French test. `correct`/`total` are the score; `details` is the
// per-question breakdown. Same sync / RLS / soft-delete rules as `sets`.
export interface FrenchAttemptRow {
  id: string;
  kind: FrenchTestKind;
  total: number;
  correct: number;
  duration_ms: number | null;
  details: FrenchAttemptDetail[];
  started_at: string;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// The section of the NYS Driver's Manual a permit-test question belongs to. A test
// either mixes every section ("all") or drills a single one.
export type DrivingSection =
  | "all"
  | "signs"
  | "rules"
  | "rightofway"
  | "speed"
  | "parking"
  | "safety"
  | "alcohol"
  | "emergencies";

// One question's outcome inside a completed driving test, kept so the stats view
// can surface which items were missed without re-deriving them.
export interface DrivingAttemptDetail {
  questionId: string;
  prompt: string;
  correct: boolean;
}

// One completed NYC learners-permit practice test. `correct`/`total` are the score;
// `section` is the section drilled ("all" = a mixed test); `details` is the
// per-question breakdown. Same sync / RLS / soft-delete rules as `sets`.
export interface DrivingAttemptRow {
  id: string;
  section: DrivingSection;
  total: number;
  correct: number;
  duration_ms: number | null;
  details: DrivingAttemptDetail[];
  started_at: string;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// The section of the DCWP Home Improvement Contractor study guide a question
// belongs to. An exam either mixes every section ("all") or drills a single one.
export type HicSection =
  | "all"
  | "licensing"
  | "contracts"
  | "advertising"
  | "operations";

// One question's outcome inside a completed HIC exam, kept so the stats view can
// surface which items were missed without re-deriving them.
export interface HicAttemptDetail {
  questionId: string;
  prompt: string;
  correct: boolean;
}

// One completed NYC Home Improvement Contractor licensing exam practice test.
// `correct`/`total` are the score; `section` is the section drilled ("all" = a
// mixed exam); `details` is the per-question breakdown. Same sync / RLS /
// soft-delete rules as `sets`.
export interface HicAttemptRow {
  id: string;
  section: HicSection;
  total: number;
  correct: number;
  duration_ms: number | null;
  details: HicAttemptDetail[];
  started_at: string;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// An article or podcast saved to read/listen to later. URL + title + a free-text
// description; `is_read` flags it done. Same sync / RLS / soft-delete rules as `sets`.
export interface ReadingItemRow {
  id: string;
  url: string;
  title: string;
  description: string | null;
  is_read: boolean;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type TipStatus = "watching" | "dismissed";

// A stock a friend flagged to watch. One row per ticker tip: who sent it, a
// free-text note, when it came in, and whether it's still being watched or
// dismissed. Same sync / RLS / soft-delete rules as `sets`.
export interface TipRow {
  id: string;
  ticker: string;
  tipped_by: string;
  note: string | null;
  status: TipStatus;
  received_at: string;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// The market indices a note can be tagged against. Fixed client-side set (not a
// table) — stored as stable keys in the `indices` jsonb array.
export type MarketIndexKey = "sp500" | "asx200" | "nasdaq";

// A source Claude cited while validating a note.
export interface MarketNoteResearchSource {
  title: string;
  url: string;
}

// One AI-research run against a note: the (possibly edited) prompt, Claude's
// grounded write-up, and the sources it consulted. Stored in `research`.
export interface MarketNoteResearch {
  id: string;
  prompt: string;
  result: string;
  sources: MarketNoteResearchSource[];
  created_at: string;
}

// A free-text note on the markets, tagged with one or more indices. Same sync /
// RLS / soft-delete rules as `sets`.
export interface MarketNoteRow {
  id: string;
  indices: MarketIndexKey[];
  body: string;
  noted_at: string;
  research: MarketNoteResearch[];
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// One day's smoking record. `smoked` is true on a smoking day, false on a
// smoke-free day; the absence of a live row means the day is unmarked.
// `cigarettes` is how many were smoked that day: null when the count is unknown
// (day marked "Smoked" without a number), 0 on a smoke-free day. One live row
// per `log_date` is kept (deduped client-side). Same sync / RLS / soft-delete
// rules as `sets`.
export type WorkstreamType = "code_cli" | "web_chat" | "email_task";
export type WorkstreamStatus = "in_progress" | "waiting_input" | "completed" | "failed";

export interface WorkstreamRow {
  id: string;
  title: string;
  type: WorkstreamType;
  status: WorkstreamStatus;
  // Terminal session id, web session id, or Gmail thread id. Null when typed by hand.
  source_id: string | null;
  last_action: string | null;
  metadata: Record<string, unknown>;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SmokingLogRow {
  id: string;
  log_date: string;
  smoked: boolean;
  cigarettes: number | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// One counted instance of the Stats page's "P" tracker, with how long it took.
// A day's count is its live rows; its time is the sum of `minutes` (null =
// not timed). Same sync / RLS / soft-delete rules as `sets`.
export interface PLogRow {
  id: string;
  log_date: string;
  minutes: number | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type ExpenseStatus = "pending" | "submitted" | "reimbursed";

// One out-of-pocket expense waiting to be paid back. `reimburse_via` is a
// free-text tag for who/how it is reimbursed (a company, a client, Venmo…);
// `status` runs pending → submitted → reimbursed, stamping `submitted_on` /
// `reimbursed_on`. `receipts` are object paths in the private `share-images`
// bucket (expenses/ prefix). Same sync / RLS / soft-delete rules as `sets`.
export interface ExpenseRow {
  id: string;
  spent_on: string;
  merchant: string;
  amount: number;
  currency: TradeCurrency;
  category: string | null;
  reimburse_via: string;
  status: ExpenseStatus;
  submitted_on: string | null;
  reimbursed_on: string | null;
  receipts: string[];
  notes: string | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// One food logged on a given day: its name plus the calories and grams of
// protein it contributed. Same sync / RLS / soft-delete rules as `sets`.
// One day's hand-marked habits, behind the Stats page's daily-habit grid. Only
// the manual habits are stored; the grid's other columns are derived from time
// allocations, tdl_items and sets at read time. A null flag means the day is
// unmarked for that habit. One live row per `habit_date` is kept (deduped
// client-side), matching `smoking_logs`.
export interface DailyHabitRow {
  id: string;
  habit_date: string;
  early_start: boolean | null;
  early_bed: boolean | null;
  // A hand-marked day off — sick, PTO, anything that legitimately stops the
  // day. Treated like a US public holiday by every derived stat except
  // Smoke-free, and like a holiday it's only ignored when nothing was logged.
  day_off: boolean;
  day_off_reason: string | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface FoodEntryRow {
  id: string;
  entry_date: string;
  name: string;
  calories: number;
  protein: number;
  // Whether this log feeds the food library. False = logged but kept out of it
  // (an AI estimate the user chose not to save).
  in_library: boolean;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type BodySex = "male" | "female";

// The daily calorie + protein targets plus the body profile used to compute a
// baseline daily burn (Mifflin-St Jeor BMR × activity_factor). One live row is
// kept (deduped client-side), matching how `stocks` / `smoking_logs` handle
// singletons. Profile fields are null until the user fills them in.
export interface FoodGoalRow {
  id: string;
  calorie_goal: number;
  protein_goal: number;
  sex: BodySex;
  age: number | null;
  height_cm: number | null;
  weight_lb: number | null;
  activity_factor: number;
  // Hand-entered baseline daily burn. Wins over the BMR × activity estimate; null = use the estimate.
  baseline_kcal: number | null;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// One ruling per reviewed email thread, written as an email review pass is
// confirmed. `email_accounts` is deliberately absent from this type: it holds
// each outside mailbox's OAuth refresh token and is readable only by the
// service-role key on the server, so the browser has no business with it.
export type EmailRuling = "added" | "skipped";

export interface EmailReviewRow {
  id: string;
  account_id: string;
  thread_id: string;
  ruling: EmailRuling;
  sender: string | null;
  subject: string | null;
  // The task the thread became, for an "added" ruling.
  item_id: string | null;
  reviewed_at: string;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

// One Trello card created from a to-do task by "Push to Trello". Written by the
// server once the card exists; read here to warn before a task is pushed twice.
export interface TdlTrelloCardRow {
  id: string;
  // Roll-forward chain root (rootItemId), so a task carried day to day reads
  // as already pushed on every one of its rows.
  thread_id: string;
  item_id: string;
  board_id: string;
  board_name: string | null;
  list_id: string;
  list_name: string | null;
  card_id: string;
  card_url: string;
  card_name: string;
  client_id: string | null;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type Database = {
  public: {
    Tables: {
      categories: {
        Row: CategoryRow;
        Insert: Partial<CategoryRow> & { id: string; name: string };
        Update: Partial<CategoryRow>;
      };
      exercises: {
        Row: ExerciseRow;
        Insert: Partial<ExerciseRow> & {
          id: string;
          name: string;
          category_id: string;
        };
        Update: Partial<ExerciseRow>;
      };
      sets: {
        Row: SetRow;
        Insert: Omit<SetRow, "volume" | "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<Omit<SetRow, "volume">>;
      };
      conflicts: {
        Row: ConflictRow;
        Insert: Partial<ConflictRow> &
          Pick<ConflictRow, "table_name" | "row_id" | "local_row" | "remote_row" | "resolved_to">;
        Update: Partial<ConflictRow>;
      };
      met_activities: {
        Row: MetActivityRow;
        Insert: Partial<MetActivityRow> &
          Pick<MetActivityRow, "id" | "name" | "met_value" | "kind">;
        Update: Partial<MetActivityRow>;
      };
      cardio_sessions: {
        Row: CardioSessionRow;
        Insert: Omit<CardioSessionRow, "met_minutes" | "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<Omit<CardioSessionRow, "met_minutes">>;
      };
      tdl_items: {
        Row: TdlItemRow;
        Insert: Partial<TdlItemRow> & {
          id: string;
          snapshot_date: string;
          section: TdlSection;
          title: string;
        };
        Update: Partial<TdlItemRow>;
      };
      tdl_days: {
        Row: TdlDayRow;
        Insert: Partial<TdlDayRow> & { snapshot_date: string };
        Update: Partial<TdlDayRow>;
      };
      tdl_categories: {
        Row: TdlCategoryRow;
        Insert: Partial<TdlCategoryRow> & { id: string; key: string; label: string };
        Update: Partial<TdlCategoryRow>;
      };
      tdl_comments: {
        Row: TdlCommentRow;
        Insert: Partial<TdlCommentRow> & {
          id: string;
          thread_id: string;
          item_id: string;
          body: string;
        };
        Update: Partial<TdlCommentRow>;
      };
      tdl_workstreams: {
        Row: TdlWorkstreamRow;
        Insert: Partial<TdlWorkstreamRow> & { id: string; category_key: string; label: string };
        Update: Partial<TdlWorkstreamRow>;
      };
      tdl_completions: {
        Row: TdlCompletionRow;
        Insert: Partial<TdlCompletionRow> & {
          id: string;
          thread_id: string;
          title: string;
          completed_on: string;
          week_start: string;
        };
        Update: Partial<TdlCompletionRow>;
      };
      tdl_board_lists: {
        Row: TdlBoardListRow;
        Insert: Partial<TdlBoardListRow> & { id: string; category_key: string; label: string };
        Update: Partial<TdlBoardListRow>;
      };
      time_tasks: {
        Row: TimeTaskRow;
        Insert: Partial<TimeTaskRow> & { id: string; name: string; color: string };
        Update: Partial<TimeTaskRow>;
      };
      time_allocations: {
        Row: TimeAllocationRow;
        Insert: Partial<TimeAllocationRow> & {
          id: string;
          date: string;
          slot: number;
          task_id: string;
        };
        Update: Partial<TimeAllocationRow>;
      };
      share_trades: {
        Row: ShareTradeRow;
        Insert: Omit<ShareTradeRow, "total" | "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<Omit<ShareTradeRow, "total">>;
      };
      stocks: {
        Row: StockRow;
        Insert: Omit<StockRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<StockRow>;
      };
      forecasts: {
        Row: ForecastRow;
        Insert: Omit<ForecastRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<ForecastRow>;
      };
      french_attempts: {
        Row: FrenchAttemptRow;
        Insert: Omit<FrenchAttemptRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<FrenchAttemptRow>;
      };
      driving_attempts: {
        Row: DrivingAttemptRow;
        Insert: Omit<DrivingAttemptRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<DrivingAttemptRow>;
      };
      hic_attempts: {
        Row: HicAttemptRow;
        Insert: Omit<HicAttemptRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<HicAttemptRow>;
      };
      reading_items: {
        Row: ReadingItemRow;
        Insert: Omit<ReadingItemRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<ReadingItemRow>;
      };
      tips: {
        Row: TipRow;
        Insert: Omit<TipRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<TipRow>;
      };
      market_notes: {
        Row: MarketNoteRow;
        Insert: Omit<MarketNoteRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<MarketNoteRow>;
      };
      smoking_logs: {
        Row: SmokingLogRow;
        Insert: Omit<SmokingLogRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<SmokingLogRow>;
      };
      p_logs: {
        Row: PLogRow;
        Insert: Omit<PLogRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<PLogRow>;
      };
      expenses: {
        Row: ExpenseRow;
        Insert: Omit<ExpenseRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<ExpenseRow>;
      };
      daily_habits: {
        Row: DailyHabitRow;
        Insert: Omit<DailyHabitRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<DailyHabitRow>;
      };
      food_entries: {
        Row: FoodEntryRow;
        Insert: Omit<FoodEntryRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<FoodEntryRow>;
      };
      food_goals: {
        Row: FoodGoalRow;
        Insert: Omit<FoodGoalRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<FoodGoalRow>;
      };
      workstreams: {
        Row: WorkstreamRow;
        Insert: Omit<WorkstreamRow, "created_at" | "user_id"> & {
          created_at?: string;
          user_id?: string | null;
        };
        Update: Partial<WorkstreamRow>;
      };
      email_reviews: {
        Row: EmailReviewRow;
        Insert: Omit<EmailReviewRow, "created_at" | "updated_at" | "user_id" | "reviewed_at"> & {
          created_at?: string;
          updated_at?: string;
          user_id?: string | null;
          reviewed_at?: string;
        };
        Update: Partial<EmailReviewRow>;
      };
      tdl_trello_cards: {
        Row: TdlTrelloCardRow;
        Insert: Omit<TdlTrelloCardRow, "created_at" | "updated_at" | "user_id"> & {
          created_at?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: Partial<TdlTrelloCardRow>;
      };
    };
  };
};
