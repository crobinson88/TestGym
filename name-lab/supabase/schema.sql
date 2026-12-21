-- Name Lab tables. Only the server touches them (with the secret key), so RLS is on with no policies.
create table if not exists settings (key text primary key, value jsonb not null);

create table if not exists runs (
  id uuid primary key, kind text not null, created_at timestamptz not null default now(),
  input jsonb, model text, usage jsonb, note text
);

create table if not exists names (
  key text primary key, name text not null, meaning text, com jsonb,
  run_id uuid, created_at timestamptz not null default now()
);

create table if not exists research (
  id uuid primary key, batch_id uuid not null, name text not null, key text not null,
  status text not null check (status in ('queued', 'running', 'done', 'error')),
  progress jsonb not null, result jsonb, error text,
  linkedin_manual text not null default 'not_checked' check (linkedin_manual in ('free', 'taken', 'not_checked')),
  dismissed boolean not null default false, usage jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists research_key on research (key);
create index if not exists research_status on research (status);

create table if not exists possible (
  key text primary key, research_id uuid not null references research (id) on delete cascade,
  notes text not null default '', saved_at timestamptz not null default now()
);

alter table settings enable row level security;
alter table runs enable row level security;
alter table names enable row level security;
alter table research enable row level security;
alter table possible enable row level security;

-- Starts queued research up to p_max running at once. The lock stops two visitors starting the same job.
create or replace function claim_research(p_max int) returns setof research
language plpgsql set search_path = public as $$
declare n int;
begin
  perform pg_advisory_xact_lock(727274);
  select count(*) into n from research where status = 'running';
  return query
    update research set status = 'running', updated_at = now()
    where id in (
      select id from research where status = 'queued'
      order by created_at, name limit greatest(p_max - n, 0)
    )
    returning *;
end $$;
revoke execute on function claim_research(int) from public, anon, authenticated;
