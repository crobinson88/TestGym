import { v4 as uuid } from "uuid";
import type {
  GymDB,
  LocalCardioSession,
  LocalCategory,
  LocalDailyHabit,
  LocalExercise,
  LocalFoodEntry,
  LocalDrivingAttempt,
  LocalHicAttempt,
  LocalFoodGoal,
  LocalForecast,
  LocalFrenchAttempt,
  LocalMarketNote,
  LocalReadingItem,
  LocalSet,
  LocalShareTrade,
  LocalSmokingLog,
  LocalPLog,
  LocalExpense,
  LocalStock,
  LocalTip,
} from "../db";
import type {
  BodySex,
  CardioSessionRow,
  CategoryRow,
  DailyHabitRow,
  DrivingAttemptDetail,
  DrivingAttemptRow,
  HicAttemptDetail,
  HicAttemptRow,
  HicSection,
  DrivingSection,
  ExerciseRow,
  FoodEntryRow,
  FoodGoalRow,
  ForecastRow,
  FrenchAttemptDetail,
  FrenchAttemptRow,
  FrenchTestKind,
  MarketIndexKey,
  MarketNoteRow,
  MarketNoteResearch,
  ReadingItemRow,
  SetRow,
  ShareTradeRow,
  SmokingLogRow,
  PLogRow,
  ExpenseRow,
  ExpenseStatus,
  StockRow,
  TipRow,
  TipStatus,
  TradeCurrency,
  TradeModel,
  TradeSide,
  WeightUnit,
} from "../database.types";
import { todayIsoDate } from "../utils";

export interface AddSetInput {
  exercise_id: string;
  category_id: string;
  weight: number;
  reps: number;
  weight_unit?: WeightUnit;
  performed_at?: string;
  target_weight?: number | null;
  target_reps?: number | null;
  notes?: string | null;
}

export interface AddExerciseInput {
  name: string;
  category_id: string;
}

export interface AddCategoryInput {
  name: string;
  sort_order?: number;
}

export interface AddCardioSessionInput {
  activity_id: string;
  minutes: number;
  performed_at?: string;
  distance?: number | null;
  calories?: number | null;
  notes?: string | null;
}

export interface AddShareTradeInput {
  ticker: string;
  side: TradeSide;
  quantity: number;
  price: number;
  currency?: TradeCurrency;
  traded_at?: string;
  notes?: string | null;
  target_price?: number | null;
  target_date?: string | null;
  links?: string[];
  images?: string[];
  models?: TradeModel[];
  is_opening?: boolean;
}

export type UpdateShareTradeInput = Partial<AddShareTradeInput>;

export interface AddForecastInput {
  ticker: string;
  base_price: number;
  target_price: number;
  target_date: string;
  made_on?: string;
  currency?: TradeCurrency;
  notes?: string | null;
}

export interface AddFrenchAttemptInput {
  kind: FrenchTestKind;
  total: number;
  correct: number;
  duration_ms?: number | null;
  details?: FrenchAttemptDetail[];
  started_at: string;
}

export interface AddDrivingAttemptInput {
  section: DrivingSection;
  total: number;
  correct: number;
  duration_ms?: number | null;
  details?: DrivingAttemptDetail[];
  started_at: string;
}

export interface AddHicAttemptInput {
  section: HicSection;
  total: number;
  correct: number;
  duration_ms?: number | null;
  details?: HicAttemptDetail[];
  started_at: string;
}

export interface AddReadingItemInput {
  url: string;
  title: string;
  description?: string | null;
}

export type UpdateReadingItemInput = Partial<AddReadingItemInput> & {
  is_read?: boolean;
};

export interface AddExpenseInput {
  spent_on: string;
  merchant: string;
  amount: number;
  currency?: TradeCurrency;
  category?: string | null;
  reimburse_via: string;
  receipts?: string[];
  notes?: string | null;
}

export type UpdateExpenseInput = Partial<AddExpenseInput> & {
  status?: ExpenseStatus;
  submitted_on?: string | null;
  reimbursed_on?: string | null;
};

export interface AddTipInput {
  ticker: string;
  tipped_by: string;
  note?: string | null;
  received_at?: string;
}

export type UpdateTipInput = Partial<AddTipInput> & {
  status?: TipStatus;
};

export interface AddMarketNoteInput {
  indices: MarketIndexKey[];
  body: string;
  noted_at?: string;
}

export type UpdateMarketNoteInput = Partial<AddMarketNoteInput>;

export interface AddFoodEntryInput {
  name: string;
  calories: number;
  protein: number;
  entry_date?: string;
  // Defaults to true: every log joins the library unless told otherwise.
  in_library?: boolean;
}

export type UpdateFoodEntryInput = Partial<AddFoodEntryInput>;

// The hand-marked habits on a `daily_habits` row. The grid's other columns are
// derived from other tables, so they are not settable.
export type DailyHabitKey = "early_start" | "early_bed";

export interface SetFoodGoalsInput {
  calorie_goal: number;
  protein_goal: number;
  sex?: BodySex;
  age?: number | null;
  height_cm?: number | null;
  weight_lb?: number | null;
  activity_factor?: number;
  baseline_kcal?: number | null;
}

const nowIso = () => new Date().toISOString();

const baseRowDefaults = (now: string) => ({
  created_at: now,
  updated_at: now,
  deleted_at: null,
});

function pendingSet(row: SetRow): LocalSet {
  return { ...row, sync_status: "pending", sync_attempts: 0, sync_last_error: null };
}

function pendingExercise(row: ExerciseRow): LocalExercise {
  return { ...row, sync_status: "pending" };
}

function pendingCategory(row: CategoryRow): LocalCategory {
  return { ...row, sync_status: "pending" };
}

function pendingCardio(row: CardioSessionRow): LocalCardioSession {
  return { ...row, sync_status: "pending", sync_attempts: 0, sync_last_error: null };
}

function pendingShareTrade(row: ShareTradeRow): LocalShareTrade {
  return { ...row, sync_status: "pending", sync_attempts: 0, sync_last_error: null };
}

function pendingStock(row: StockRow): LocalStock {
  return { ...row, sync_status: "pending" };
}

function pendingForecast(row: ForecastRow): LocalForecast {
  return { ...row, sync_status: "pending" };
}

function pendingFrenchAttempt(row: FrenchAttemptRow): LocalFrenchAttempt {
  return { ...row, sync_status: "pending" };
}

function pendingDrivingAttempt(row: DrivingAttemptRow): LocalDrivingAttempt {
  return { ...row, sync_status: "pending" };
}

function pendingHicAttempt(row: HicAttemptRow): LocalHicAttempt {
  return { ...row, sync_status: "pending" };
}

function pendingReadingItem(row: ReadingItemRow): LocalReadingItem {
  return { ...row, sync_status: "pending" };
}

function pendingTip(row: TipRow): LocalTip {
  return { ...row, sync_status: "pending" };
}

function pendingMarketNote(row: MarketNoteRow): LocalMarketNote {
  return { ...row, sync_status: "pending" };
}

function pendingSmokingLog(row: SmokingLogRow): LocalSmokingLog {
  return { ...row, sync_status: "pending" };
}

function pendingPLog(row: PLogRow): LocalPLog {
  return { ...row, sync_status: "pending" };
}

function pendingExpense(row: ExpenseRow): LocalExpense {
  return { ...row, sync_status: "pending" };
}

function pendingDailyHabit(row: DailyHabitRow): LocalDailyHabit {
  return { ...row, sync_status: "pending" };
}

function pendingFoodEntry(row: FoodEntryRow): LocalFoodEntry {
  return { ...row, sync_status: "pending" };
}

function pendingFoodGoal(row: FoodGoalRow): LocalFoodGoal {
  return { ...row, sync_status: "pending" };
}

const clampNonNeg = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

const normaliseTicker = (t: string) => t.trim().toUpperCase();

export interface MutationDeps {
  db: GymDB;
  now?: () => string;
  onChange?: () => void;
}

export function createMutations({ db, now = nowIso, onChange }: MutationDeps) {
  const notify = () => onChange?.();

  async function addSet(input: AddSetInput): Promise<LocalSet> {
    const id = uuid();
    const ts = now();
    const row: SetRow = {
      id,
      exercise_id: input.exercise_id,
      category_id: input.category_id,
      weight: input.weight,
      reps: input.reps,
      weight_unit: input.weight_unit ?? "lbs",
      performed_at: input.performed_at ?? todayIsoDate(),
      target_weight: input.target_weight ?? null,
      target_reps: input.target_reps ?? null,
      notes: input.notes ?? null,
      volume: null,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingSet(row);
    await db.sets.put(local);
    notify();
    return local;
  }

  async function updateSet(
    id: string,
    patch: Partial<AddSetInput>,
  ): Promise<LocalSet | null> {
    const existing = await db.sets.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalSet = {
      ...existing,
      ...patch,
      updated_at: ts,
      sync_status: "pending",
      sync_attempts: 0,
      sync_last_error: null,
    };
    await db.sets.put(updated);
    notify();
    return updated;
  }

  async function deleteSet(id: string): Promise<void> {
    const existing = await db.sets.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    const updated: LocalSet = {
      ...existing,
      deleted_at: ts,
      updated_at: ts,
      sync_status: "pending",
      sync_attempts: 0,
      sync_last_error: null,
    };
    await db.sets.put(updated);
    notify();
  }

  async function restoreSet(id: string): Promise<void> {
    const existing = await db.sets.get(id);
    if (!existing || !existing.deleted_at) return;
    const updated: LocalSet = {
      ...existing,
      deleted_at: null,
      updated_at: now(),
      sync_status: "pending",
      sync_attempts: 0,
      sync_last_error: null,
    };
    await db.sets.put(updated);
    notify();
  }

  async function addExercise(input: AddExerciseInput): Promise<LocalExercise> {
    const id = uuid();
    const ts = now();
    const row: ExerciseRow = {
      id,
      name: input.name,
      category_id: input.category_id,
      is_archived: true,
      ready_for_increase: false,
      ...baseRowDefaults(ts),
    };
    const local = pendingExercise(row);
    await db.exercises.put(local);
    notify();
    return local;
  }

  async function setExerciseActive(
    id: string,
    active: boolean,
  ): Promise<LocalExercise | null> {
    const existing = await db.exercises.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalExercise = {
      ...existing,
      is_archived: !active,
      updated_at: ts,
      sync_status: "pending",
    };
    await db.exercises.put(updated);
    notify();
    return updated;
  }

  async function renameExercise(
    id: string,
    name: string,
  ): Promise<LocalExercise | null> {
    const existing = await db.exercises.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalExercise = {
      ...existing,
      name: name.trim(),
      updated_at: ts,
      sync_status: "pending",
    };
    await db.exercises.put(updated);
    notify();
    return updated;
  }

  async function setExerciseReadyForIncrease(
    id: string,
    ready: boolean,
  ): Promise<LocalExercise | null> {
    const existing = await db.exercises.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalExercise = {
      ...existing,
      ready_for_increase: ready,
      updated_at: ts,
      sync_status: "pending",
    };
    await db.exercises.put(updated);
    notify();
    return updated;
  }

  async function addCategory(input: AddCategoryInput): Promise<LocalCategory> {
    const id = uuid();
    const ts = now();
    const row: CategoryRow = {
      id,
      name: input.name,
      sort_order: input.sort_order ?? 0,
      ...baseRowDefaults(ts),
    };
    const local = pendingCategory(row);
    await db.categories.put(local);
    notify();
    return local;
  }

  async function addCardioSession(input: AddCardioSessionInput): Promise<LocalCardioSession> {
    const activity = await db.met_activities.get(input.activity_id);
    if (!activity || activity.deleted_at) {
      throw new Error(`unknown activity_id: ${input.activity_id}`);
    }
    const id = uuid();
    const ts = now();
    const row: CardioSessionRow = {
      id,
      activity_id: input.activity_id,
      performed_at: input.performed_at ?? todayIsoDate(),
      minutes: input.minutes,
      distance: input.distance ?? null,
      calories: input.calories ?? null,
      notes: input.notes ?? null,
      met_value_snapshot: activity.met_value,
      met_minutes: activity.met_value * input.minutes,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingCardio(row);
    await db.cardio_sessions.put(local);
    notify();
    return local;
  }

  async function deleteCardioSession(id: string): Promise<void> {
    const existing = await db.cardio_sessions.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    const updated: LocalCardioSession = {
      ...existing,
      deleted_at: ts,
      updated_at: ts,
      sync_status: "pending",
      sync_attempts: 0,
      sync_last_error: null,
    };
    await db.cardio_sessions.put(updated);
    notify();
  }

  async function addShareTrade(input: AddShareTradeInput): Promise<LocalShareTrade> {
    const id = uuid();
    const ts = now();
    const row: ShareTradeRow = {
      id,
      ticker: input.ticker.trim().toUpperCase(),
      side: input.side,
      quantity: input.quantity,
      price: input.price,
      currency: input.currency ?? "USD",
      traded_at: input.traded_at ?? todayIsoDate(),
      notes: input.notes ?? null,
      target_price: input.target_price ?? null,
      target_date: input.target_date ?? null,
      links: input.links ?? [],
      images: input.images ?? [],
      models: input.models ?? [],
      is_opening: input.is_opening ?? false,
      total: null,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingShareTrade(row);
    await db.share_trades.put(local);
    notify();
    return local;
  }

  async function updateShareTrade(
    id: string,
    patch: UpdateShareTradeInput,
  ): Promise<LocalShareTrade | null> {
    const existing = await db.share_trades.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalShareTrade = {
      ...existing,
      ...patch,
      ticker: patch.ticker ? patch.ticker.trim().toUpperCase() : existing.ticker,
      updated_at: ts,
      sync_status: "pending",
      sync_attempts: 0,
      sync_last_error: null,
    };
    await db.share_trades.put(updated);
    notify();
    return updated;
  }

  async function deleteShareTrade(id: string): Promise<void> {
    const existing = await db.share_trades.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    const updated: LocalShareTrade = {
      ...existing,
      deleted_at: ts,
      updated_at: ts,
      sync_status: "pending",
      sync_attempts: 0,
      sync_last_error: null,
    };
    await db.share_trades.put(updated);
    notify();
  }

  // Stocks are keyed by ticker in the UI but by uuid in the DB. Find the live
  // row for a ticker or create one, so "general notes of the stock" has a home.
  async function ensureStock(ticker: string, name?: string | null): Promise<LocalStock> {
    const t = normaliseTicker(ticker);
    const all = await db.stocks.toArray();
    const existing = all.find((s) => s.ticker === t && !s.deleted_at);
    if (existing) {
      if (name && !existing.name) {
        return (await updateStock(existing.id, { name })) ?? existing;
      }
      return existing;
    }
    const id = uuid();
    const ts = now();
    const row: StockRow = {
      id,
      ticker: t,
      name: name ?? null,
      notes: null,
      links: [],
      documents: [],
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingStock(row);
    await db.stocks.put(local);
    notify();
    return local;
  }

  async function updateStock(
    id: string,
    patch: Partial<Pick<StockRow, "name" | "notes" | "links" | "documents">>,
  ): Promise<LocalStock | null> {
    const existing = await db.stocks.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalStock = {
      ...existing,
      ...patch,
      updated_at: ts,
      sync_status: "pending",
    };
    await db.stocks.put(updated);
    notify();
    return updated;
  }

  async function addForecast(input: AddForecastInput): Promise<LocalForecast> {
    const id = uuid();
    const ts = now();
    const row: ForecastRow = {
      id,
      ticker: normaliseTicker(input.ticker),
      base_price: input.base_price,
      target_price: input.target_price,
      target_date: input.target_date,
      made_on: input.made_on ?? todayIsoDate(),
      currency: input.currency ?? "USD",
      notes: input.notes ?? null,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingForecast(row);
    await db.forecasts.put(local);
    notify();
    return local;
  }

  async function deleteForecast(id: string): Promise<void> {
    const existing = await db.forecasts.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    await db.forecasts.put({ ...existing, deleted_at: ts, updated_at: ts, sync_status: "pending" });
    notify();
  }

  async function addFrenchAttempt(input: AddFrenchAttemptInput): Promise<LocalFrenchAttempt> {
    const id = uuid();
    const ts = now();
    const row: FrenchAttemptRow = {
      id,
      kind: input.kind,
      total: input.total,
      correct: input.correct,
      duration_ms: input.duration_ms ?? null,
      details: input.details ?? [],
      started_at: input.started_at,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingFrenchAttempt(row);
    await db.french_attempts.put(local);
    notify();
    return local;
  }

  async function addDrivingAttempt(input: AddDrivingAttemptInput): Promise<LocalDrivingAttempt> {
    const id = uuid();
    const ts = now();
    const row: DrivingAttemptRow = {
      id,
      section: input.section,
      total: input.total,
      correct: input.correct,
      duration_ms: input.duration_ms ?? null,
      details: input.details ?? [],
      started_at: input.started_at,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingDrivingAttempt(row);
    await db.driving_attempts.put(local);
    notify();
    return local;
  }

  async function addHicAttempt(input: AddHicAttemptInput): Promise<LocalHicAttempt> {
    const id = uuid();
    const ts = now();
    const row: HicAttemptRow = {
      id,
      section: input.section,
      total: input.total,
      correct: input.correct,
      duration_ms: input.duration_ms ?? null,
      details: input.details ?? [],
      started_at: input.started_at,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingHicAttempt(row);
    await db.hic_attempts.put(local);
    notify();
    return local;
  }

  async function addReadingItem(input: AddReadingItemInput): Promise<LocalReadingItem> {
    const id = uuid();
    const ts = now();
    const row: ReadingItemRow = {
      id,
      url: input.url.trim(),
      title: input.title.trim(),
      description: input.description?.trim() || null,
      is_read: false,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingReadingItem(row);
    await db.reading_items.put(local);
    notify();
    return local;
  }

  async function updateReadingItem(
    id: string,
    patch: UpdateReadingItemInput,
  ): Promise<LocalReadingItem | null> {
    const existing = await db.reading_items.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalReadingItem = {
      ...existing,
      ...patch,
      url: patch.url !== undefined ? patch.url.trim() : existing.url,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
      description:
        patch.description !== undefined
          ? patch.description?.trim() || null
          : existing.description,
      updated_at: ts,
      sync_status: "pending",
    };
    await db.reading_items.put(updated);
    notify();
    return updated;
  }

  async function deleteReadingItem(id: string): Promise<void> {
    const existing = await db.reading_items.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    await db.reading_items.put({
      ...existing,
      deleted_at: ts,
      updated_at: ts,
      sync_status: "pending",
    });
    notify();
  }

  async function addTip(input: AddTipInput): Promise<LocalTip> {
    const id = uuid();
    const ts = now();
    const row: TipRow = {
      id,
      ticker: normaliseTicker(input.ticker),
      tipped_by: input.tipped_by.trim(),
      note: input.note?.trim() || null,
      status: "watching",
      received_at: input.received_at ?? todayIsoDate(),
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingTip(row);
    await db.tips.put(local);
    notify();
    return local;
  }

  async function updateTip(id: string, patch: UpdateTipInput): Promise<LocalTip | null> {
    const existing = await db.tips.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalTip = {
      ...existing,
      ...patch,
      ticker: patch.ticker !== undefined ? normaliseTicker(patch.ticker) : existing.ticker,
      tipped_by: patch.tipped_by !== undefined ? patch.tipped_by.trim() : existing.tipped_by,
      note: patch.note !== undefined ? patch.note?.trim() || null : existing.note,
      updated_at: ts,
      sync_status: "pending",
    };
    await db.tips.put(updated);
    notify();
    return updated;
  }

  async function deleteTip(id: string): Promise<void> {
    const existing = await db.tips.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    await db.tips.put({ ...existing, deleted_at: ts, updated_at: ts, sync_status: "pending" });
    notify();
  }

  async function addMarketNote(input: AddMarketNoteInput): Promise<LocalMarketNote> {
    const id = uuid();
    const ts = now();
    const row: MarketNoteRow = {
      id,
      indices: input.indices,
      body: input.body.trim(),
      noted_at: input.noted_at ?? todayIsoDate(),
      research: [],
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingMarketNote(row);
    await db.market_notes.put(local);
    notify();
    return local;
  }

  async function updateMarketNote(
    id: string,
    patch: UpdateMarketNoteInput,
  ): Promise<LocalMarketNote | null> {
    const existing = await db.market_notes.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalMarketNote = {
      ...existing,
      ...patch,
      body: patch.body !== undefined ? patch.body.trim() : existing.body,
      updated_at: ts,
      sync_status: "pending",
    };
    await db.market_notes.put(updated);
    notify();
    return updated;
  }

  async function deleteMarketNote(id: string): Promise<void> {
    const existing = await db.market_notes.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    await db.market_notes.put({
      ...existing,
      deleted_at: ts,
      updated_at: ts,
      sync_status: "pending",
    });
    notify();
  }

  // Prepend an AI-research run to a note's research log (newest first).
  async function addMarketNoteResearch(
    id: string,
    entry: MarketNoteResearch,
  ): Promise<LocalMarketNote | null> {
    const existing = await db.market_notes.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalMarketNote = {
      ...existing,
      research: [entry, ...(existing.research ?? [])],
      updated_at: ts,
      sync_status: "pending",
    };
    await db.market_notes.put(updated);
    notify();
    return updated;
  }

  // The day's live smoking rows (newest first). One live row per day is kept, but
  // offline races can leave duplicates, so callers resolve the newest and clean
  // up the rest.
  async function liveSmokingRows(date: string): Promise<LocalSmokingLog[]> {
    const all = await db.smoking_logs.toArray();
    return all
      .filter((r) => r.log_date === date && !r.deleted_at)
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }

  // Soft-delete every live row for the day (not just the newest) so stray
  // duplicates can't leave the day looking marked.
  async function clearSmoking(live: LocalSmokingLog[]): Promise<null> {
    if (live.length === 0) return null;
    const ts = now();
    for (const row of live) {
      await db.smoking_logs.put({
        ...row,
        deleted_at: ts,
        updated_at: ts,
        sync_status: "pending",
      });
    }
    notify();
    return null;
  }

  // Write the day's `smoked` flag and `cigarettes` count, updating the existing
  // live row when there is one, otherwise creating it.
  async function writeSmoking(
    date: string,
    smoked: boolean,
    cigarettes: number | null,
    existing?: LocalSmokingLog,
  ): Promise<LocalSmokingLog> {
    const ts = now();
    if (existing) {
      const updated: LocalSmokingLog = {
        ...existing,
        smoked,
        cigarettes,
        updated_at: ts,
        sync_status: "pending",
      };
      await db.smoking_logs.put(updated);
      notify();
      return updated;
    }
    const id = uuid();
    const row: SmokingLogRow = {
      id,
      log_date: date,
      smoked,
      cigarettes,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingSmokingLog(row);
    await db.smoking_logs.put(local);
    notify();
    return local;
  }

  // The Today toggle: mark the day smoked/smoke-free, or `null` to clear the mark.
  // A smoke-free day is 0 cigarettes; a smoking day keeps any count already
  // entered (from the Stats calendar), otherwise leaves it unknown (null).
  async function setSmoked(
    date: string,
    smoked: boolean | null,
  ): Promise<LocalSmokingLog | null> {
    const live = await liveSmokingRows(date);
    if (smoked === null) return clearSmoking(live);
    const existing = live[0];
    // A smoking day carries a positive count already entered (Stats calendar),
    // else stays unknown; never carry 0 (that would read as "smoked, 0 cigs").
    const prev = existing?.cigarettes ?? 0;
    const cigarettes = smoked ? (prev > 0 ? prev : null) : 0;
    return writeSmoking(date, smoked, cigarettes, existing);
  }

  // The Stats calendar: set the day's cigarette count. A count > 0 marks the day
  // smoked; 0 marks it smoke-free; `null` clears the mark (soft-delete).
  async function setCigaretteCount(
    date: string,
    count: number | null,
  ): Promise<LocalSmokingLog | null> {
    const live = await liveSmokingRows(date);
    if (count === null) return clearSmoking(live);
    const n = Math.max(0, Math.floor(count));
    return writeSmoking(date, n > 0, n, live[0]);
  }

  // A logged minutes value: whole, non-negative, or null when not timed.
  function cleanMinutes(minutes: number | null | undefined): number | null {
    if (minutes == null || !Number.isFinite(minutes)) return null;
    return Math.max(0, Math.round(minutes));
  }

  // The Stats "P" tracker: one row per counted instance, with its minutes.
  async function addPLog(date: string, minutes: number | null): Promise<LocalPLog> {
    const id = uuid();
    const ts = now();
    const row: PLogRow = {
      id,
      log_date: date,
      minutes: cleanMinutes(minutes),
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingPLog(row);
    await db.p_logs.put(local);
    notify();
    return local;
  }

  async function updatePLog(id: string, minutes: number | null): Promise<LocalPLog | null> {
    const existing = await db.p_logs.get(id);
    if (!existing || existing.deleted_at) return null;
    const updated: LocalPLog = {
      ...existing,
      minutes: cleanMinutes(minutes),
      updated_at: now(),
      sync_status: "pending",
    };
    await db.p_logs.put(updated);
    notify();
    return updated;
  }

  async function deletePLog(id: string): Promise<void> {
    const existing = await db.p_logs.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    await db.p_logs.put({ ...existing, deleted_at: ts, updated_at: ts, sync_status: "pending" });
    notify();
  }

  // Expense reimbursements. Amounts are rounded to cents; text is trimmed with
  // blanks stored as null, except the two required fields.
  function cleanAmount(n: number): number {
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
  }

  async function addExpense(input: AddExpenseInput): Promise<LocalExpense> {
    const id = uuid();
    const ts = now();
    const row: ExpenseRow = {
      id,
      spent_on: input.spent_on,
      merchant: input.merchant.trim(),
      amount: cleanAmount(input.amount),
      currency: input.currency ?? "USD",
      category: input.category?.trim() || null,
      reimburse_via: input.reimburse_via.trim(),
      status: "pending",
      submitted_on: null,
      reimbursed_on: null,
      receipts: input.receipts ?? [],
      notes: input.notes?.trim() || null,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingExpense(row);
    await db.expenses.put(local);
    notify();
    return local;
  }

  async function updateExpense(
    id: string,
    patch: UpdateExpenseInput,
  ): Promise<LocalExpense | null> {
    const existing = await db.expenses.get(id);
    if (!existing || existing.deleted_at) return null;
    const updated: LocalExpense = {
      ...existing,
      ...patch,
      merchant: patch.merchant !== undefined ? patch.merchant.trim() : existing.merchant,
      amount: patch.amount !== undefined ? cleanAmount(patch.amount) : existing.amount,
      category:
        patch.category !== undefined ? patch.category?.trim() || null : existing.category,
      reimburse_via:
        patch.reimburse_via !== undefined ? patch.reimburse_via.trim() : existing.reimburse_via,
      notes: patch.notes !== undefined ? patch.notes?.trim() || null : existing.notes,
      updated_at: now(),
      sync_status: "pending",
    };
    await db.expenses.put(updated);
    notify();
    return updated;
  }

  // Moves expenses to a status, stamping the date it happened. Stepping back
  // clears the later stamps so a row never claims to be reimbursed while pending.
  async function setExpenseStatus(
    ids: string[],
    status: ExpenseStatus,
    on: string = todayIsoDate(),
  ): Promise<void> {
    const ts = now();
    const rows = (await db.expenses.bulkGet(ids)).filter(
      (r): r is LocalExpense => !!r && !r.deleted_at && r.status !== status,
    );
    if (rows.length === 0) return;
    await db.expenses.bulkPut(
      rows.map((r) => ({
        ...r,
        status,
        submitted_on: status === "pending" ? null : (r.submitted_on ?? on),
        reimbursed_on: status === "reimbursed" ? (r.reimbursed_on ?? on) : null,
        updated_at: ts,
        sync_status: "pending" as const,
      })),
    );
    notify();
  }

  async function deleteExpense(id: string): Promise<void> {
    const existing = await db.expenses.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    await db.expenses.put({ ...existing, deleted_at: ts, updated_at: ts, sync_status: "pending" });
    notify();
  }

  async function liveHabitRows(date: string): Promise<LocalDailyHabit[]> {
    const all = await db.daily_habits.toArray();
    return all
      .filter((r) => r.habit_date === date && !r.deleted_at)
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }

  // A row with nothing hand-set on it says nothing, so it's soft-deleted rather
  // than left behind as an all-null row.
  function habitRowIsEmpty(row: DailyHabitRow): boolean {
    return row.early_start === null && row.early_bed === null && !row.day_off;
  }

  // Mark (or clear) a day off — sick, PTO, anything that legitimately stops the
  // day. `off = false` clears it and its reason together. Shares the day's
  // `daily_habits` row with the hand-set habit flags.
  async function setDayOff(
    date: string,
    off: boolean,
    reason: string | null = null,
  ): Promise<LocalDailyHabit | null> {
    const live = await liveHabitRows(date);
    const existing = live[0];
    const ts = now();
    // Soft-delete stray duplicates left by offline races, keeping the newest.
    for (const dupe of live.slice(1)) {
      await db.daily_habits.put({
        ...dupe,
        deleted_at: ts,
        updated_at: ts,
        sync_status: "pending",
      });
    }
    const trimmed = reason?.trim() ?? null;
    if (existing) {
      const next: LocalDailyHabit = {
        ...existing,
        day_off: off,
        day_off_reason: off ? (trimmed || null) : null,
        updated_at: ts,
        sync_status: "pending",
      };
      const empty = habitRowIsEmpty(next);
      await db.daily_habits.put(empty ? { ...next, deleted_at: ts } : next);
      notify();
      return empty ? null : next;
    }
    if (!off) {
      notify();
      return null;
    }
    const id = uuid();
    const row: DailyHabitRow = {
      id,
      habit_date: date,
      early_start: null,
      early_bed: null,
      day_off: true,
      day_off_reason: trimmed || null,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingDailyHabit(row);
    await db.daily_habits.put(local);
    notify();
    return local;
  }

  // The Stats habit grid: mark one hand-tracked habit for a day. `true` = hit,
  // `false` = missed, `null` = unmarked. The day's row is soft-deleted once no
  // habit on it is marked, so an all-null day reads as "no data" everywhere.
  async function setDailyHabit(
    date: string,
    habit: DailyHabitKey,
    value: boolean | null,
  ): Promise<LocalDailyHabit | null> {
    const live = await liveHabitRows(date);
    const existing = live[0];
    const ts = now();
    // Soft-delete stray duplicates left by offline races, keeping the newest.
    for (const dupe of live.slice(1)) {
      await db.daily_habits.put({
        ...dupe,
        deleted_at: ts,
        updated_at: ts,
        sync_status: "pending",
      });
    }
    if (existing) {
      const next: LocalDailyHabit = {
        ...existing,
        [habit]: value,
        updated_at: ts,
        sync_status: "pending",
      };
      const empty = habitRowIsEmpty(next);
      await db.daily_habits.put(empty ? { ...next, deleted_at: ts } : next);
      notify();
      return empty ? null : next;
    }
    if (value === null) {
      notify();
      return null;
    }
    const id = uuid();
    const row: DailyHabitRow = {
      id,
      habit_date: date,
      early_start: habit === "early_start" ? value : null,
      early_bed: habit === "early_bed" ? value : null,
      day_off: false,
      day_off_reason: null,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingDailyHabit(row);
    await db.daily_habits.put(local);
    notify();
    return local;
  }

  async function addFoodEntry(input: AddFoodEntryInput): Promise<LocalFoodEntry> {
    const id = uuid();
    const ts = now();
    const row: FoodEntryRow = {
      id,
      entry_date: input.entry_date ?? todayIsoDate(),
      name: input.name.trim(),
      calories: clampNonNeg(input.calories),
      protein: clampNonNeg(input.protein),
      in_library: input.in_library ?? true,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingFoodEntry(row);
    await db.food_entries.put(local);
    notify();
    return local;
  }

  async function updateFoodEntry(
    id: string,
    patch: UpdateFoodEntryInput,
  ): Promise<LocalFoodEntry | null> {
    const existing = await db.food_entries.get(id);
    if (!existing) return null;
    const ts = now();
    const updated: LocalFoodEntry = {
      ...existing,
      name: patch.name !== undefined ? patch.name.trim() : existing.name,
      calories: patch.calories !== undefined ? clampNonNeg(patch.calories) : existing.calories,
      protein: patch.protein !== undefined ? clampNonNeg(patch.protein) : existing.protein,
      entry_date: patch.entry_date !== undefined ? patch.entry_date : existing.entry_date,
      in_library:
        patch.in_library !== undefined ? patch.in_library : (existing.in_library ?? true),
      updated_at: ts,
      sync_status: "pending",
    };
    await db.food_entries.put(updated);
    notify();
    return updated;
  }

  async function deleteFoodEntry(id: string): Promise<void> {
    const existing = await db.food_entries.get(id);
    if (!existing || existing.deleted_at) return;
    const ts = now();
    await db.food_entries.put({
      ...existing,
      deleted_at: ts,
      updated_at: ts,
      sync_status: "pending",
    });
    notify();
  }

  // The daily goals are a single live row (deduped client-side, like `stocks`).
  // Offline races can leave duplicates, so resolve the newest and clean up the rest.
  async function liveFoodGoalRows(): Promise<LocalFoodGoal[]> {
    const all = await db.food_goals.toArray();
    return all
      .filter((r) => !r.deleted_at)
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }

  // Round a nullable positive measurement (age/height/weight) or clear it.
  const posOrNull = (n: number | null | undefined): number | null =>
    n == null || !Number.isFinite(n) || n <= 0 ? null : n;

  // Update the single live goals row when there is one, otherwise create it.
  // Soft-delete any stray duplicates so the day can't read two goal rows. The
  // body-profile fields are optional: an absent field keeps the current value
  // (or the default on create) so callers can patch just the goals.
  async function setFoodGoals(input: SetFoodGoalsInput): Promise<LocalFoodGoal> {
    const live = await liveFoodGoalRows();
    const ts = now();
    const calorie_goal = Math.max(0, Math.floor(input.calorie_goal));
    const protein_goal = Math.max(0, Math.floor(input.protein_goal));
    const [current, ...dupes] = live;
    for (const dupe of dupes) {
      await db.food_goals.put({ ...dupe, deleted_at: ts, updated_at: ts, sync_status: "pending" });
    }

    const profile = {
      sex: input.sex ?? current?.sex ?? "male",
      age:
        input.age !== undefined
          ? posOrNull(input.age) === null
            ? null
            : Math.floor(input.age as number)
          : current?.age ?? null,
      height_cm: input.height_cm !== undefined ? posOrNull(input.height_cm) : current?.height_cm ?? null,
      weight_lb: input.weight_lb !== undefined ? posOrNull(input.weight_lb) : current?.weight_lb ?? null,
      activity_factor:
        input.activity_factor !== undefined
          ? Math.max(1, input.activity_factor)
          : current?.activity_factor ?? 1.2,
      baseline_kcal:
        input.baseline_kcal !== undefined
          ? input.baseline_kcal == null || !Number.isFinite(input.baseline_kcal) || input.baseline_kcal < 0
            ? null
            : Math.round(input.baseline_kcal)
          : current?.baseline_kcal ?? null,
    };

    if (current) {
      const updated: LocalFoodGoal = {
        ...current,
        calorie_goal,
        protein_goal,
        ...profile,
        updated_at: ts,
        sync_status: "pending",
      };
      await db.food_goals.put(updated);
      notify();
      return updated;
    }
    const id = uuid();
    const row: FoodGoalRow = {
      id,
      calorie_goal,
      protein_goal,
      ...profile,
      client_id: id,
      user_id: null,
      ...baseRowDefaults(ts),
    };
    const local = pendingFoodGoal(row);
    await db.food_goals.put(local);
    notify();
    return local;
  }

  return {
    addSet,
    updateSet,
    deleteSet,
    restoreSet,
    addExercise,
    setExerciseActive,
    renameExercise,
    setExerciseReadyForIncrease,
    addCategory,
    addCardioSession,
    deleteCardioSession,
    addShareTrade,
    updateShareTrade,
    deleteShareTrade,
    ensureStock,
    updateStock,
    addForecast,
    deleteForecast,
    addFrenchAttempt,
    addDrivingAttempt,
    addHicAttempt,
    addReadingItem,
    updateReadingItem,
    deleteReadingItem,
    addTip,
    updateTip,
    deleteTip,
    addMarketNote,
    updateMarketNote,
    deleteMarketNote,
    addMarketNoteResearch,
    setSmoked,
    setCigaretteCount,
    addPLog,
    updatePLog,
    deletePLog,
    addExpense,
    updateExpense,
    setExpenseStatus,
    deleteExpense,
    setDailyHabit,
    setDayOff,
    addFoodEntry,
    updateFoodEntry,
    deleteFoodEntry,
    setFoodGoals,
  };
}

export type Mutations = ReturnType<typeof createMutations>;
