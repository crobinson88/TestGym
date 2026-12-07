import type { ExpenseStatus } from "@/lib/database.types";

export const STATUS_STYLE: Record<ExpenseStatus, string> = {
  pending: "border-warn/40 bg-warn/15 text-warn",
  submitted: "border-accent/40 bg-accent/15 text-accent",
  reimbursed: "border-success/40 bg-success/15 text-success",
};
