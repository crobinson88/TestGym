import type { ExpenseRow, ExpenseStatus, TradeCurrency } from "@/lib/database.types";

type Expense = Pick<
  ExpenseRow,
  | "id"
  | "spent_on"
  | "merchant"
  | "amount"
  | "currency"
  | "category"
  | "reimburse_via"
  | "status"
  | "submitted_on"
  | "reimbursed_on"
  | "receipts"
  | "notes"
  | "created_at"
  | "deleted_at"
>;

export const CURRENCIES: readonly TradeCurrency[] = ["USD", "GBP", "EUR", "AUD"];

export const EXPENSE_CATEGORIES = [
  "Travel",
  "Meals",
  "Lodging",
  "Transport",
  "Supplies",
  "Software",
  "Other",
] as const;

export const EXPENSE_STATUSES: readonly ExpenseStatus[] = ["pending", "submitted", "reimbursed"];

export const STATUS_LABEL: Record<ExpenseStatus, string> = {
  pending: "To submit",
  submitted: "Submitted",
  reimbursed: "Reimbursed",
};

// Tapping the status pill steps forward and wraps, like the TDL status cycle.
export function nextExpenseStatus(status: ExpenseStatus): ExpenseStatus {
  const i = EXPENSE_STATUSES.indexOf(status);
  return EXPENSE_STATUSES[(i + 1) % EXPENSE_STATUSES.length];
}

// "$1,234.50", "12.5", "€ 3,00" won't all be typed, but a pasted figure with a
// symbol or thousands commas should still parse. Null = not a usable amount.
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[\s,$£€]/g, "").replace(/^A\$/i, "");
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === "" || cleaned === ".") return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

const SYMBOL: Record<TradeCurrency, string> = { USD: "$", GBP: "£", EUR: "€", AUD: "A$" };

export function formatMoney(amount: number, currency: TradeCurrency = "USD"): string {
  const n = Number(amount);
  const abs = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${n < 0 ? "−" : ""}${SYMBOL[currency] ?? ""}${abs}`;
}

export function tagKey(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, " ");
}

// The tags used so far, most recently used first, deduped case-insensitively.
// The spelling shown is the one on the newest expense carrying the tag.
export function reimburseTags(expenses: readonly Expense[]): string[] {
  const live = sortExpenses(expenses.filter((e) => !e.deleted_at && e.reimburse_via.trim()));
  const seen = new Map<string, string>();
  for (const e of live) {
    const key = tagKey(e.reimburse_via);
    if (!seen.has(key)) seen.set(key, e.reimburse_via.trim());
  }
  return [...seen.values()];
}

// Newest spend first; same-day ties by entry time, newest first.
export function sortExpenses<T extends Pick<Expense, "spent_on" | "created_at">>(
  expenses: readonly T[],
): T[] {
  return [...expenses].sort((a, b) => {
    if (a.spent_on !== b.spent_on) return a.spent_on < b.spent_on ? 1 : -1;
    return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;
  });
}

export interface MoneyTotal {
  currency: TradeCurrency;
  amount: number;
}

// Totals kept per currency: adding dollars to pounds would be a meaningless figure.
export function totalsByCurrency(expenses: readonly Pick<Expense, "amount" | "currency">[]): MoneyTotal[] {
  const sums = new Map<TradeCurrency, number>();
  for (const e of expenses) {
    sums.set(e.currency, (sums.get(e.currency) ?? 0) + Number(e.amount));
  }
  return CURRENCIES.filter((c) => sums.has(c)).map((currency) => ({
    currency,
    amount: Math.round((sums.get(currency) ?? 0) * 100) / 100,
  }));
}

export function formatTotals(totals: readonly MoneyTotal[]): string {
  if (totals.length === 0) return formatMoney(0);
  return totals.map((t) => formatMoney(t.amount, t.currency)).join(" + ");
}

export interface TagSummary {
  key: string;
  label: string;
  pending: MoneyTotal[];
  submitted: MoneyTotal[];
  reimbursed: MoneyTotal[];
  pendingCount: number;
  submittedCount: number;
  reimbursedCount: number;
}

// One row per reimburser, the ones still owing money first (in tag recency
// order), fully reimbursed ones after.
export function summariseByTag(expenses: readonly Expense[]): TagSummary[] {
  const live = expenses.filter((e) => !e.deleted_at);
  const out: TagSummary[] = [];
  for (const label of reimburseTags(live)) {
    const key = tagKey(label);
    const mine = live.filter((e) => tagKey(e.reimburse_via) === key);
    const by = (s: ExpenseStatus) => mine.filter((e) => e.status === s);
    out.push({
      key,
      label,
      pending: totalsByCurrency(by("pending")),
      submitted: totalsByCurrency(by("submitted")),
      reimbursed: totalsByCurrency(by("reimbursed")),
      pendingCount: by("pending").length,
      submittedCount: by("submitted").length,
      reimbursedCount: by("reimbursed").length,
    });
  }
  const owing = (s: TagSummary) => s.pendingCount + s.submittedCount > 0;
  return [...out.filter(owing), ...out.filter((s) => !owing(s))];
}

export type StatusFilter = "open" | ExpenseStatus | "all";

export const STATUS_FILTERS: readonly { key: StatusFilter; label: string }[] = [
  { key: "open", label: "Outstanding" },
  { key: "pending", label: "To submit" },
  { key: "submitted", label: "Submitted" },
  { key: "reimbursed", label: "Reimbursed" },
  { key: "all", label: "All" },
];

export function matchesStatus(status: ExpenseStatus, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "open") return status !== "reimbursed";
  return status === filter;
}

export interface ExpenseFilter {
  tag?: string | null;
  status?: StatusFilter;
  query?: string;
}

export function filterExpenses<T extends Expense>(expenses: readonly T[], f: ExpenseFilter): T[] {
  const tag = f.tag ? tagKey(f.tag) : null;
  const terms = (f.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return sortExpenses(
    expenses.filter((e) => {
      if (e.deleted_at) return false;
      if (tag && tagKey(e.reimburse_via) !== tag) return false;
      if (!matchesStatus(e.status, f.status ?? "all")) return false;
      if (terms.length === 0) return true;
      const hay = [e.merchant, e.notes ?? "", e.category ?? "", e.reimburse_via]
        .join(" ")
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    }),
  );
}

const CSV_HEADERS = [
  "date",
  "merchant",
  "category",
  "amount",
  "currency",
  "reimburse_via",
  "status",
  "submitted_on",
  "reimbursed_on",
  "receipts",
  "notes",
] as const;

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// Oldest first, which is how a claim form reads.
export function expensesCsv(expenses: readonly Expense[]): string {
  const rows = sortExpenses(expenses.filter((e) => !e.deleted_at)).reverse();
  const lines: string[] = [CSV_HEADERS.join(",")];
  for (const e of rows) {
    lines.push(
      [
        e.spent_on,
        e.merchant,
        e.category,
        Number(e.amount).toFixed(2),
        e.currency,
        e.reimburse_via,
        STATUS_LABEL[e.status],
        e.submitted_on,
        e.reimbursed_on,
        e.receipts.length,
        e.notes,
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  return lines.join("\n") + "\n";
}

export function csvFilename(tag: string | null, today: string): string {
  const slug = tag ? tagKey(tag).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "";
  return `expenses${slug ? `-${slug}` : ""}-${today}.csv`;
}

export interface MonthSpend {
  month: string; // YYYY-MM
  label: string; // "Dec", or "Dec 25" when it is not the end month's year
  total: number;
  count: number;
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + by;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string, endMonth: string): string {
  const [y, m] = month.split("-");
  const name = MONTH_SHORT[Number(m) - 1];
  return y === endMonth.slice(0, 4) ? name : `${name} ${y.slice(2)}`;
}

// Spend per calendar month (by `spent_on`) in one currency, every status
// counted, ending at `endMonth` and zero-filled so a quiet month still shows.
export function monthlySpend(
  expenses: readonly Pick<Expense, "spent_on" | "amount" | "currency" | "deleted_at">[],
  currency: TradeCurrency,
  endMonth: string,
  months = 12,
): MonthSpend[] {
  const start = shiftMonth(endMonth, -(months - 1));
  const buckets = new Map<string, { total: number; count: number }>();
  for (const e of expenses) {
    if (e.deleted_at || e.currency !== currency) continue;
    const m = e.spent_on.slice(0, 7);
    if (m < start || m > endMonth) continue;
    const b = buckets.get(m) ?? { total: 0, count: 0 };
    b.total += Number(e.amount);
    b.count += 1;
    buckets.set(m, b);
  }
  return Array.from({ length: months }, (_, i) => {
    const month = shiftMonth(start, i);
    const b = buckets.get(month);
    return {
      month,
      label: monthLabel(month, endMonth),
      total: Math.round((b?.total ?? 0) * 100) / 100,
      count: b?.count ?? 0,
    };
  });
}

// The currency to chart by default: the one with the most expenses (ties go to
// the fixed CURRENCIES order), USD when there are none.
export function primaryCurrency(
  expenses: readonly Pick<Expense, "currency" | "deleted_at">[],
): TradeCurrency {
  const counts = new Map<TradeCurrency, number>();
  for (const e of expenses) {
    if (!e.deleted_at) counts.set(e.currency, (counts.get(e.currency) ?? 0) + 1);
  }
  let best: TradeCurrency = "USD";
  let bestCount = 0;
  for (const c of CURRENCIES) {
    const n = counts.get(c) ?? 0;
    if (n > bestCount) {
      best = c;
      bestCount = n;
    }
  }
  return best;
}

export function usedCurrencies(
  expenses: readonly Pick<Expense, "currency" | "deleted_at">[],
): TradeCurrency[] {
  const used = new Set(expenses.filter((e) => !e.deleted_at).map((e) => e.currency));
  return CURRENCIES.filter((c) => used.has(c));
}
