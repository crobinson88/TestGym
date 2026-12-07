-- Expense reimbursements: one row per out-of-pocket expense to be paid back.
-- `reimburse_via` is a free-text tag naming who/how it gets paid back (a
-- company, a client, Venmo, …); `status` tracks the claim from logged →
-- submitted → reimbursed. Receipt photos live in the private `share-images`
-- bucket under expenses/, the row stores object paths in `receipts`.
-- Same RLS / Realtime / soft-delete rules as `sets`.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  spent_on date not null default current_date,
  merchant text not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'USD' check (currency in ('USD', 'GBP', 'EUR', 'AUD')),
  category text,
  reimburse_via text not null,
  status text not null default 'pending' check (status in ('pending', 'submitted', 'reimbursed')),
  submitted_on date,
  reimbursed_on date,
  receipts jsonb not null default '[]',
  notes text,
  client_id uuid,
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index expenses_spent_on_idx on public.expenses (spent_on);
create index expenses_status_idx on public.expenses (status);

alter table public.expenses enable row level security;

create policy "expenses_charlie" on public.expenses
  for all to public
  using ((auth.jwt() ->> 'email') = 'charlie@theglassmarket.co')
  with check ((auth.jwt() ->> 'email') = 'charlie@theglassmarket.co');

create trigger set_updated_at_expenses
  before update on public.expenses
  for each row execute function public.set_updated_at();

alter publication supabase_realtime add table public.expenses;
