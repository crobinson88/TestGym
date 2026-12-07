import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { sortExpenses } from "./compute";

export function useExpenses() {
  return useLiveQuery(async () => {
    const all = await db.expenses.toArray();
    return sortExpenses(all.filter((e) => !e.deleted_at)).map((e) => ({
      ...e,
      amount: Number(e.amount),
      receipts: e.receipts ?? [],
    }));
  }, []);
}

export function useExpense(id?: string) {
  return useLiveQuery(async () => {
    if (!id) return undefined;
    return (await db.expenses.get(id)) ?? null;
  }, [id]);
}
