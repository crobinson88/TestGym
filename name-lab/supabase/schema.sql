-- Name Lab lives in its own schema inside the TestGym Supabase project.
-- Safe to run again: everything is "if not exists" / "or replace".
create schema if not exists namelab;
revoke all on schema namelab from public;

create table if not exists namelab.settings (key text primary key, value jsonb not null);

create table if not exists namelab.runs (
  id uuid primary key, kind text not null, created_at timestamptz not null default now(),
  input jsonb, model text, usage jsonb, note text
);

create table if not exists namelab.names (
  key text primary key, name text not null, meaning text, com jsonb,
  run_id uuid, created_at timestamptz not null default now()
);

create table if not exists namelab.research (
  id uuid primary key, batch_id uuid not null, name text not null, key text not null,
  status text not null check (status in ('queued', 'running', 'done', 'error')),
  progress jsonb not null, result jsonb, error text,
  linkedin_manual text not null default 'not_checked' check (linkedin_manual in ('free', 'taken', 'not_checked')),
  dismissed boolean not null default false, usage jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists research_key on namelab.research (key);
create index if not exists research_status on namelab.research (status);

create table if not exists namelab.possible (
  key text primary key, research_id uuid not null references namelab.research (id) on delete cascade,
  notes text not null default '', saved_at timestamptz not null default now()
);

-- Starts queued research up to p_max running at once. The lock stops two visitors starting the same job.
create or replace function namelab.claim_research(p_max int) returns setof namelab.research
language plpgsql set search_path = namelab, pg_temp as $$
declare n int;
begin
  perform pg_advisory_xact_lock(727274);
  select count(*) into n from namelab.research where status = 'running';
  return query
    update namelab.research set status = 'running', updated_at = now()
    where id in (
      select id from namelab.research where status = 'queued'
      order by created_at, name limit greatest(p_max - n, 0)
    )
    returning *;
end $$;
revoke execute on function namelab.claim_research(int) from public;
