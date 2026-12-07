import { describe, expect, it } from "vitest";
import type { ExpenseRow } from "@/lib/database.types";
import {
  csvFilename,
  expensesCsv,
  filterExpenses,
  formatMoney,
  formatTotals,
  nextExpenseStatus,
  parseAmount,
  reimburseTags,
  summariseByTag,
  totalsByCurrency,
} from "./compute";

let n = 0;
function exp(p: Partial<ExpenseRow>): ExpenseRow {
  n += 1;
  return {
    id: `e${n}`,
    spent_on: "2026-12-01",
    merchant: "Cafe",
    amount: 10,
    currency: "USD",
    category: null,
    reimburse_via: "TGM",
    status: "pending",
    submitted_on: null,
    reimbursed_on: null,
    receipts: [],
    notes: null,
    client_id: null,
    user_id: null,
    created_at: `2026-12-01T00:00:${String(n).padStart(2, "0")}Z`,
    updated_at: "2026-12-01T00:00:00Z",
    deleted_at: null,
    ...p,
  };
}

describe("parseAmount", () => {
  it("parses plain, symbol and comma figures to cents", () => {
    expect(parseAmount("12")).toBe(12);
    expect(parseAmount("12.345")).toBe(12.35);
    expect(parseAmount("$1,234.50")).toBe(1234.5);
    expect(parseAmount(" £ 8.2 ")).toBe(8.2);
    expect(parseAmount(".5")).toBe(0.5);
  });

  it("rejects blanks, zero, negatives and junk", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount(".")).toBeNull();
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("-3")).toBeNull();
    expect(parseAmount("12a")).toBeNull();
    expect(parseAmount("1.2.3")).toBeNull();
  });
});

describe("formatMoney / totals", () => {
  it("formats with the currency symbol", () => {
    expect(formatMoney(1234.5)).toBe("$1,234.50");
    expect(formatMoney(3, "GBP")).toBe("£3.00");
    expect(formatMoney(3, "AUD")).toBe("A$3.00");
  });

  it("keeps currencies apart and in a fixed order", () => {
    const t = totalsByCurrency([
      { amount: 1.1, currency: "EUR" },
      { amount: 2.2, currency: "USD" },
      { amount: 0.1, currency: "USD" },
    ]);
    expect(t).toEqual([
      { currency: "USD", amount: 2.3 },
      { currency: "EUR", amount: 1.1 },
    ]);
    expect(formatTotals(t)).toBe("$2.30 + €1.10");
    expect(formatTotals([])).toBe("$0.00");
  });

  it("coerces string amounts from the wire", () => {
    expect(totalsByCurrency([{ amount: "4.5" as unknown as number, currency: "USD" }])).toEqual([
      { currency: "USD", amount: 4.5 },
    ]);
  });
});

describe("nextExpenseStatus", () => {
  it("cycles pending → submitted → reimbursed → pending", () => {
    expect(nextExpenseStatus("pending")).toBe("submitted");
    expect(nextExpenseStatus("submitted")).toBe("reimbursed");
    expect(nextExpenseStatus("reimbursed")).toBe("pending");
  });
});

describe("reimburseTags", () => {
  it("dedupes case-insensitively, newest use first with its spelling", () => {
    const tags = reimburseTags([
      exp({ reimburse_via: "tgm", spent_on: "2026-11-01" }),
      exp({ reimburse_via: "Venmo – Sam", spent_on: "2026-11-15" }),
      exp({ reimburse_via: "TGM ", spent_on: "2026-12-02" }),
      exp({ reimburse_via: "Client X", spent_on: "2026-12-05", deleted_at: "x" }),
    ]);
    expect(tags).toEqual(["TGM", "Venmo – Sam"]);
  });
});

describe("summariseByTag", () => {
  it("splits each reimburser's money by status and puts settled ones last", () => {
    const rows = [
      exp({ reimburse_via: "Done Co", spent_on: "2026-12-06", status: "reimbursed", amount: 5 }),
      exp({ reimburse_via: "TGM", amount: 10 }),
      exp({ reimburse_via: "tgm", amount: 2.5, status: "submitted" }),
      exp({ reimburse_via: "TGM", amount: 4, currency: "GBP" }),
    ];
    const s = summariseByTag(rows);
    expect(s.map((x) => x.label)).toEqual(["TGM", "Done Co"]);
    expect(s[0].pending).toEqual([
      { currency: "USD", amount: 10 },
      { currency: "GBP", amount: 4 },
    ]);
    expect(s[0].submitted).toEqual([{ currency: "USD", amount: 2.5 }]);
    expect(s[0].pendingCount).toBe(2);
    expect(s[0].submittedCount).toBe(1);
    expect(s[1].reimbursedCount).toBe(1);
  });
});

describe("filterExpenses", () => {
  const rows = [
    exp({ merchant: "Delta", reimburse_via: "TGM", spent_on: "2026-12-03", category: "Travel" }),
    exp({ merchant: "Uber", reimburse_via: "Client X", status: "submitted", spent_on: "2026-12-04" }),
    exp({ merchant: "Hotel", reimburse_via: "tgm", status: "reimbursed", spent_on: "2026-12-02" }),
    exp({ merchant: "Gone", deleted_at: "x" }),
  ];

  it("outstanding hides reimbursed and sorts newest first", () => {
    expect(filterExpenses(rows, { status: "open" }).map((e) => e.merchant)).toEqual(["Uber", "Delta"]);
  });

  it("filters by tag case-insensitively", () => {
    expect(filterExpenses(rows, { tag: "TGM" }).map((e) => e.merchant)).toEqual(["Delta", "Hotel"]);
  });

  it("searches merchant, category, tag and notes", () => {
    expect(filterExpenses(rows, { query: "travel" }).map((e) => e.merchant)).toEqual(["Delta"]);
    expect(filterExpenses(rows, { query: "client" }).map((e) => e.merchant)).toEqual(["Uber"]);
  });
});

describe("expensesCsv", () => {
  it("writes oldest first and escapes", () => {
    const csv = expensesCsv([
      exp({ merchant: "B, Inc", spent_on: "2026-12-02", amount: 3 }),
      exp({ merchant: "A", spent_on: "2026-12-01", receipts: ["expenses/x.jpg"], notes: 'say "hi"' }),
    ]);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe(
      "date,merchant,category,amount,currency,reimburse_via,status,submitted_on,reimbursed_on,receipts,notes",
    );
    expect(lines[1]).toBe('2026-12-01,A,,10.00,USD,TGM,To submit,,,1,"say ""hi"""');
    expect(lines[2]).toBe('2026-12-02,"B, Inc",,3.00,USD,TGM,To submit,,,0,');
  });

  it("names the file after the tag", () => {
    expect(csvFilename("Client X / NY", "2026-12-07")).toBe("expenses-client-x-ny-2026-12-07.csv");
    expect(csvFilename(null, "2026-12-07")).toBe("expenses-2026-12-07.csv");
  });
});
