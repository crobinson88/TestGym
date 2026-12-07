import { Suspense, lazy, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Download, Paperclip, Plus, Search, Undo2, Wallet } from "lucide-react";
import { cn, relativeDay, todayIsoDate } from "@/lib/utils";
import { syncEngine } from "@/lib/sync";
import type { ExpenseStatus } from "@/lib/database.types";
import type { LocalExpense } from "@/lib/db";
import { useExpenses } from "../hooks";
import { STATUS_STYLE } from "../statusStyle";
import {
  STATUS_FILTERS,
  STATUS_LABEL,
  csvFilename,
  expensesCsv,
  filterExpenses,
  formatMoney,
  formatTotals,
  nextExpenseStatus,
  summariseByTag,
  tagKey,
  totalsByCurrency,
  type StatusFilter,
} from "../compute";

// recharts is heavy; the list shouldn't wait on it.
const MonthlySpendChart = lazy(() => import("../MonthlySpendChart"));

type Snapshot = Pick<LocalExpense, "id" | "status" | "submitted_on" | "reimbursed_on">;

function parseStatus(v: string | null): StatusFilter {
  return STATUS_FILTERS.some((f) => f.key === v) ? (v as StatusFilter) : "open";
}

export default function ExpensesHome() {
  const expenses = useExpenses();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tag = params.get("via");
  const status = parseStatus(params.get("status"));
  const [query, setQuery] = useState("");
  const [undo, setUndo] = useState<{ label: string; rows: Snapshot[] } | null>(null);

  const summaries = useMemo(() => summariseByTag(expenses ?? []), [expenses]);
  const tagged = useMemo(
    () => filterExpenses(expenses ?? [], { tag, status: "all" }),
    [expenses, tag],
  );
  const visible = useMemo(
    () => filterExpenses(expenses ?? [], { tag, status, query }),
    [expenses, tag, status, query],
  );

  if (expenses === undefined) {
    return <div className="p-6 text-center text-muted">Loading…</div>;
  }

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  const pending = expenses.filter((e) => e.status === "pending");
  const submitted = expenses.filter((e) => e.status === "submitted");
  const outstanding = totalsByCurrency([...pending, ...submitted]);

  const visiblePending = visible.filter((e) => e.status === "pending");
  const visibleSubmitted = visible.filter((e) => e.status === "submitted");

  async function bulk(rows: LocalExpense[], to: ExpenseStatus) {
    const snapshot = rows.map(({ id, status, submitted_on, reimbursed_on }) => ({
      id,
      status,
      submitted_on,
      reimbursed_on,
    }));
    await syncEngine.mutations.setExpenseStatus(
      rows.map((r) => r.id),
      to,
    );
    setUndo({
      label: `${rows.length} marked ${STATUS_LABEL[to].toLowerCase()}`,
      rows: snapshot,
    });
  }

  async function undoBulk() {
    if (!undo) return;
    for (const r of undo.rows) {
      await syncEngine.mutations.updateExpense(r.id, {
        status: r.status,
        submitted_on: r.submitted_on,
        reimbursed_on: r.reimbursed_on,
      });
    }
    setUndo(null);
  }

  function exportCsv() {
    const csv = expensesCsv(visible);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename(tag, todayIsoDate());
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 p-4 pb-24">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Expenses</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            disabled={visible.length === 0}
            aria-label="Export shown expenses as CSV"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line text-text transition hover:bg-surface2 active:scale-[0.98] disabled:opacity-40"
          >
            <Download className="h-5 w-5" />
          </button>
          <button
            onClick={() => navigate(tag ? `/expenses/add?via=${encodeURIComponent(tag)}` : "/expenses/add")}
            className="flex h-11 items-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-semibold text-bg transition active:scale-[0.98]"
          >
            <Plus className="h-5 w-5" /> Add
          </button>
        </div>
      </header>

      {expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-muted">
          <Wallet className="mx-auto mb-3 h-8 w-8 text-accent" />
          No expenses yet. Add one — snap the receipt and tag who pays you back.
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs uppercase tracking-wider text-muted">Owed to you</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{formatTotals(outstanding)}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted">To submit · {pending.length}</p>
                <p className="font-semibold tabular-nums text-warn">
                  {formatTotals(totalsByCurrency(pending))}
                </p>
              </div>
              <div>
                <p className="text-muted">Awaiting payment · {submitted.length}</p>
                <p className="font-semibold tabular-nums text-accent">
                  {formatTotals(totalsByCurrency(submitted))}
                </p>
              </div>
            </div>
          </section>

          <Suspense fallback={<div className="h-[290px] rounded-2xl border border-line bg-surface" />}>
            <MonthlySpendChart expenses={tagged} tag={tag} />
          </Suspense>

          <section>
            <h2 className="mb-2 px-1 text-xs uppercase tracking-wider text-muted">Reimburse via</h2>
            <ul className="space-y-2">
              {summaries.map((s) => {
                const active = tag !== null && tagKey(tag) === s.key;
                const open = s.pendingCount + s.submittedCount;
                return (
                  <li key={s.key}>
                    <button
                      onClick={() => setParam("via", active ? null : s.label)}
                      aria-pressed={active}
                      className={cn(
                        "flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99]",
                        active ? "border-accent bg-accent/10" : "border-line bg-surface hover:bg-surface2",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{s.label}</p>
                        <p className="text-xs text-muted">
                          {open > 0
                            ? [
                                s.pendingCount > 0 && `${s.pendingCount} to submit`,
                                s.submittedCount > 0 && `${s.submittedCount} submitted`,
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : `All settled · ${s.reimbursedCount} reimbursed`}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 font-semibold tabular-nums",
                          open > 0 ? "text-text" : "text-muted",
                        )}
                      >
                        {open > 0
                          ? formatTotals(totalsByCurrency([...s.pending, ...s.submitted]))
                          : formatTotals(s.reimbursed)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="space-y-3">
            <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex w-max gap-2">
                {STATUS_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setParam("status", f.key === "open" ? null : f.key)}
                    aria-pressed={status === f.key}
                    className={cn(
                      "h-10 rounded-full border px-4 text-sm font-medium transition",
                      status === f.key
                        ? "border-accent bg-accent text-bg"
                        : "border-line text-muted hover:text-text",
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-accent">
              <Search className="h-4 w-4 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search merchant, notes…"
                className="h-full flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
              />
            </label>

            {(visiblePending.length > 0 || visibleSubmitted.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {visiblePending.length > 0 && (
                  <button
                    onClick={() => bulk(visiblePending, "submitted")}
                    className="h-10 rounded-xl border border-line px-3 text-sm font-medium hover:bg-surface2"
                  >
                    Mark {visiblePending.length} submitted ·{" "}
                    {formatTotals(totalsByCurrency(visiblePending))}
                  </button>
                )}
                {visibleSubmitted.length > 0 && (
                  <button
                    onClick={() => bulk(visibleSubmitted, "reimbursed")}
                    className="h-10 rounded-xl border border-line px-3 text-sm font-medium hover:bg-surface2"
                  >
                    Mark {visibleSubmitted.length} reimbursed ·{" "}
                    {formatTotals(totalsByCurrency(visibleSubmitted))}
                  </button>
                )}
              </div>
            )}

            {undo && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface2 px-3 py-2 text-sm">
                <span>{undo.label}</span>
                <button
                  onClick={undoBulk}
                  className="flex h-9 items-center gap-1 rounded-lg px-2 font-medium text-accent hover:bg-surface"
                >
                  <Undo2 className="h-4 w-4" /> Undo
                </button>
              </div>
            )}

            {visible.length === 0 ? (
              <p className="px-1 py-6 text-center text-sm text-muted">Nothing matches.</p>
            ) : (
              <>
                <p className="px-1 text-xs text-muted">
                  {visible.length} expense{visible.length === 1 ? "" : "s"} ·{" "}
                  {formatTotals(totalsByCurrency(visible))}
                </p>
                <ul className="space-y-2">
                  {visible.map((e) => (
                    <ExpenseCard
                      key={e.id}
                      expense={e}
                      onOpen={() => navigate(`/expenses/add/${e.id}`)}
                    />
                  ))}
                </ul>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function ExpenseCard({ expense: e, onOpen }: { expense: LocalExpense; onOpen: () => void }) {
  async function cycle() {
    await syncEngine.mutations.setExpenseStatus([e.id], nextExpenseStatus(e.status));
  }

  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-line bg-surface p-3",
        e.status === "reimbursed" && "opacity-70",
      )}
    >
      <button onClick={onOpen} className="min-w-0 flex-1 text-left active:opacity-70">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{e.merchant}</span>
          {e.receipts.length > 0 && (
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted" aria-label="Has receipt" />
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">
          {[relativeDay(e.spent_on), e.category, e.reimburse_via].filter(Boolean).join(" · ")}
        </p>
        {e.notes && <p className="mt-1 line-clamp-1 text-sm text-muted">{e.notes}</p>}
      </button>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="font-semibold tabular-nums">{formatMoney(e.amount, e.currency)}</span>
        <button
          onClick={cycle}
          aria-label={`Status: ${STATUS_LABEL[e.status]}. Tap to change`}
          className={cn(
            "h-8 rounded-full border px-2.5 text-xs font-medium transition active:scale-95",
            STATUS_STYLE[e.status],
          )}
        >
          {STATUS_LABEL[e.status]}
        </button>
      </div>
    </li>
  );
}
