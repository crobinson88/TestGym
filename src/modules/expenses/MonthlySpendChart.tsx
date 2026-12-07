import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn, todayIsoDate } from "@/lib/utils";
import type { LocalExpense } from "@/lib/db";
import type { TradeCurrency } from "@/lib/database.types";
import {
  formatMoney,
  monthlySpend,
  primaryCurrency,
  usedCurrencies,
  type MonthSpend,
} from "./compute";

// Colours come from the theme tokens via `currentColor` (an SVG fill can't read
// a CSS variable, but it can inherit `color`), so light mode needs no hexes.
export default function MonthlySpendChart({
  expenses,
  tag,
}: {
  expenses: LocalExpense[];
  tag: string | null;
}) {
  const currencies = useMemo(() => usedCurrencies(expenses), [expenses]);
  const [picked, setPicked] = useState<TradeCurrency | null>(null);
  const currency =
    picked && currencies.includes(picked) ? picked : primaryCurrency(expenses);
  const endMonth = todayIsoDate().slice(0, 7);
  const data = useMemo(
    () => monthlySpend(expenses, currency, endMonth, 12),
    [expenses, currency, endMonth],
  );

  const thisMonth = data[data.length - 1]?.total ?? 0;
  const yearTotal = data.reduce((s, d) => s + d.total, 0);

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-xs uppercase tracking-wider text-muted">
            Spent per month{tag ? ` · ${tag}` : ""}
          </h2>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatMoney(thisMonth, currency)}</p>
          <p className="text-xs text-muted">
            this month · {formatMoney(yearTotal, currency)} over 12 months
          </p>
        </div>
        {currencies.length > 1 && (
          <div className="flex shrink-0 rounded-xl border border-line p-0.5" role="group" aria-label="Currency">
            {currencies.map((c) => (
              <button
                key={c}
                onClick={() => setPicked(c)}
                aria-pressed={c === currency}
                className={cn(
                  "h-9 min-w-[44px] rounded-lg px-2 text-xs font-medium transition",
                  c === currency ? "bg-surface2 text-text" : "text-muted",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        className="mt-3 h-44 text-muted"
        role="img"
        aria-label={`Monthly spend in ${currency}: ${data
          .map((d) => `${d.label} ${formatMoney(d.total, currency)}`)
          .join(", ")}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap={4}>
            <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.15} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "currentColor", fontSize: 11 }}
              ticks={data.filter((_, i) => (data.length - 1 - i) % 2 === 0).map((d) => d.label)}
              interval={0}
            />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "currentColor", fontSize: 11 }}
              tickFormatter={(v: number) => compactMoney(v, currency)}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: "currentColor", fillOpacity: 0.08 }}
              content={<SpendTooltip currency={currency} />}
            />
            <Bar
              dataKey="total"
              className="text-accent"
              fill="currentColor"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function compactMoney(v: number, currency: TradeCurrency): string {
  const s = formatMoney(0, currency).replace(/[\d.,]/g, "");
  if (v >= 1000) return `${s}${Math.round(v / 100) / 10}k`;
  return `${s}${Math.round(v)}`;
}

function SpendTooltip({
  active,
  payload,
  currency,
}: {
  active?: boolean;
  payload?: { payload: MonthSpend }[];
  currency: TradeCurrency;
}) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  const [y, m] = d.month.split("-").map(Number);
  const name = new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
  return (
    <div className="rounded-lg border border-line bg-bg px-3 py-2 text-xs text-text shadow-lg">
      <p className="text-muted">{name}</p>
      <p className="text-sm font-semibold tabular-nums">{formatMoney(d.total, currency)}</p>
      <p className="text-muted">
        {d.count} expense{d.count === 1 ? "" : "s"}
      </p>
    </div>
  );
}
