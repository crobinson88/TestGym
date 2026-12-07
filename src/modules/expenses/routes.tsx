import { lazy, Suspense } from "react";
import { Route } from "react-router-dom";

const ExpensesHome = lazy(() => import("./pages/ExpensesHome"));
const AddExpense = lazy(() => import("./pages/AddExpense"));

function Fallback() {
  return <div className="p-6 text-center text-muted">Loading…</div>;
}

function wrap(node: React.ReactNode) {
  return <Suspense fallback={<Fallback />}>{node}</Suspense>;
}

export function expenseRoutes() {
  return (
    <Route path="/expenses">
      <Route index element={wrap(<ExpensesHome />)} />
      <Route path="add" element={wrap(<AddExpense />)} />
      <Route path="add/:id" element={wrap(<AddExpense />)} />
    </Route>
  );
}
