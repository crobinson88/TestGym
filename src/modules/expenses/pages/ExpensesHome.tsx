import { Suspense, lazy, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BarChart3, Check, Download, Paperclip, Plus, Search, Undo2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { ListCard, ListRow } from "@/components/ui/ListRow";
import { IconButton, PageHeader } from "@/components/ui/PageHeader";
import { StickyActions } from "@/components/ui/StickyActions";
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
  const [showChart, setShowChart] = useState(false);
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

  const addPath = tag ? `/expenses/add?via=${encodeURIComponent(tag)}` : "/expenses/add";
  const hasBulk = visiblePending.length > 0 || visibleSubmitted.length > 0;

  return (
    <div className="pb-44">
      <PageHeader
        title="Expenses"
        actions={
          <>
            <IconButton
              label={showChart ? "Hide monthly spend chart" : "Show monthly spend chart"}
              onClick={() => setShowChart((v) => !v)}
              className={showChart ? "text-accent" : undefined}
            >
              <BarChart3 className="h-5 w-5" />
            </IconButton>
            <IconButton label="Add expense" onClick={() => navigate(addPath)}>
              <Plus className="h-5 w-5" />
            </IconButton>
            <IconButton label="Export shown expenses as CSV" onClick={exportCsv} disabled={visible.length === 0}>
              <Download className="h-5 w-5" />
            </IconButton>
          </>
        }
      />

      <div className="space-y-5 px-4">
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
              <div className="mt-3 grid grid-cols-2 gap-2">
                <OwedTile
                  label="To submit"
                  count={pending.length}
                  amount={formatTotals(totalsByCurrency(pending))}
                  tone="text-warn"
                  active={status === "pending"}
                  onClick={() => setParam("status", status === "pending" ? null : "pending")}
                />
                <OwedTile
                  label="Awaiting"
                  count={submitted.length}
                  amount={formatTotals(totalsByCurrency(submitted))}
                  tone="text-accent"
                  active={status === "submitted"}
                  onClick={() => setParam("status", status === "submitted" ? null : "submitted")}
                />
              </div>
            </section>

            {showChart && (
              <Suspense fallback={<div className="h-[290px] rounded-2xl border border-line bg-surface" />}>
                <MonthlySpendChart expenses={tagged} tag={tag} />
              </Suspense>
            )}

            <ListCard title="Reimburse via">
              {summaries.map((s) => {
                const active = tag !== null && tagKey(tag) === s.key;
                const open = s.pendingCount + s.submittedCount;
                return (
                  <ListRow
                    key={s.key}
                    onClick={() => setParam("via", active ? null : s.label)}
                    ariaLabel={`${active ? "Stop filtering by" : "Filter by"} ${s.label}`}
                    className={active ? "bg-accent/10" : undefined}
                    lead={
                      <span
                        className={cn(
                          "flex h-6 w-6 items-center justify-center rounded-full border",
                          active ? "border-accent bg-accent text-bg" : "border-line",
                        )}
                      >
                        {active && <Check className="h-4 w-4" />}
                      </span>
                    }
                    title={s.label}
                    detail={
                      open > 0
                        ? [
                            s.pendingCount > 0 && `${s.pendingCount} to submit`,
                            s.submittedCount > 0 && `${s.submittedCount} submitted`,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : `All settled · ${s.reimbursedCount} reimbursed`
                    }
                    right={
                      <span className={cn("shrink-0 font-semibold tabular-nums", open > 0 ? "text-text" : "text-muted")}>
                        {open > 0
                          ? formatTotals(totalsByCurrency([...s.pending, ...s.submitted]))
                          : formatTotals(s.reimbursed)}
                      </span>
                    }
                  />
                );
              })}
            </ListCard>

            <section className="space-y-3">
              <ChipRow label="Status">
                {STATUS_FILTERS.map((f) => (
                  <Chip
                    key={f.key}
                    active={status === f.key}
                    onClick={() => setParam("status", f.key === "open" ? null : f.key)}
                  >
                    {f.label}
                  </Chip>
                ))}
              </ChipRow>

              <label className="flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-accent">
                <Search className="h-4 w-4 text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search merchant, notes…"
                  className="h-full flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
                />
              </label>

              {visible.length === 0 ? (
                <p className="px-1 py-6 text-center text-sm text-muted">Nothing matches.</p>
              ) : (
                <ListCard
                  title={`${visible.length} expense${visible.length === 1 ? "" : "s"}`}
                  action={
                    <span className="text-xs font-semibold tabular-nums text-muted">
                      {formatTotals(totalsByCurrency(visible))}
                    </span>
                  }
                >
                  {visible.map((e) => (
                    <ExpenseRow key={e.id} expense={e} onOpen={() => navigate(`/expenses/add/${e.id}`)} />
                  ))}
                </ListCard>
              )}
            </section>
          </>
        )}
      </div>

      <StickyActions
        className="bottom-[calc(4.5rem+env(safe-area-inset-bottom))] pb-3 lg:bottom-0 lg:pb-4"
        summary={
          undo ? (
            <>
              <span className="text-text">{undo.label}</span>
              <button
                type="button"
                onClick={undoBulk}
                className="-my-2 flex h-11 items-center gap-1 rounded-lg px-2 font-medium text-accent hover:bg-surface"
              >
                <Undo2 className="h-4 w-4" /> Undo
              </button>
            </>
          ) : hasBulk ? (
            <span>Acts on the {visible.length} shown · {formatTotals(totalsByCurrency([...visiblePending, ...visibleSubmitted]))}</span>
          ) : undefined
        }
      >
        {hasBulk ? (
          <>
            {visiblePending.length > 0 && (
              <Button
                variant={visibleSubmitted.length > 0 ? "secondary" : "primary"}
                className="min-w-0 flex-1"
                onClick={() => bulk(visiblePending, "submitted")}
              >
                <span className="truncate">Submit {visiblePending.length}</span>
              </Button>
            )}
            {visibleSubmitted.length > 0 && (
              <Button className="min-w-0 flex-1" onClick={() => bulk(visibleSubmitted, "reimbursed")}>
                <span className="truncate">Mark {visibleSubmitted.length} paid</span>
              </Button>
            )}
          </>
        ) : (
          <Button className="flex-1" onClick={() => navigate(addPath)}>
            <Plus className="mr-1 h-5 w-5" /> Add expense
          </Button>
        )}
      </StickyActions>
    </div>
  );
}

function OwedTile({
  label,
  count,
  amount,
  tone,
  active,
  onClick,
}: {
  label: string;
  count: number;
  amount: string;
  tone: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "min-h-[60px] rounded-xl border px-3 py-2 text-left text-sm transition active:scale-[0.98]",
        active ? "border-accent bg-accent/10" : "border-line bg-surface2/50 hover:bg-surface2",
      )}
    >
      <p className="text-muted">
        {label} · {count}
      </p>
      <p className={cn("truncate font-semibold tabular-nums", tone)}>{amount}</p>
    </button>
  );
}

function ExpenseRow({ expense: e, onOpen }: { expense: LocalExpense; onOpen: () => void }) {
  async function cycle() {
    await syncEngine.mutations.setExpenseStatus([e.id], nextExpenseStatus(e.status));
  }

  return (
    <div className={cn("flex min-h-[60px] items-center gap-3 px-4 py-2.5", e.status === "reimbursed" && "opacity-70")}>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left active:opacity-70">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-base font-semibold">{e.merchant}</span>
          {e.receipts.length > 0 && (
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted" aria-label="Has receipt" />
          )}
        </span>
        <span className="block truncate text-sm text-muted">
          {[relativeDay(e.spent_on), e.category, e.reimburse_via].filter(Boolean).join(" · ")}
        </span>
        {e.notes && <span className="mt-0.5 block line-clamp-1 text-sm text-muted">{e.notes}</span>}
      </button>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-semibold tabular-nums">{formatMoney(e.amount, e.currency)}</span>
        <button
          type="button"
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
    </div>
  );
}
