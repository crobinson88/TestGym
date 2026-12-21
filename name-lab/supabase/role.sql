-- The login Name Lab connects with. It can use the namelab schema and nothing else:
-- no gym tables, no auth, no storage. Run after schema.sql, as the postgres user.
do $$
begin
  if not exists (select from pg_roles where rolname = 'namelab_app') then
    -- No password yet, so it can't log in until you set one (see README → Put it online).
    create role namelab_app login noinherit nocreatedb nocreaterole nobypassrls connection limit 20;
  end if;
end $$;
alter role namelab_app set search_path = namelab;
alter role namelab_app set statement_timeout = '30s';
grant usage on schema namelab to namelab_app;
grant select, insert, update, delete on all tables in schema namelab to namelab_app;
grant execute on function namelab.claim_research(int) to namelab_app;

-- Every login gets what PUBLIC is granted. bulk_load_sets writes gym sets with owner rights and was
-- open to PUBLIC; only the service role (the import script) needs it.
revoke execute on function public.bulk_load_sets(jsonb) from public;
-- New functions made by postgres stop being runnable by every login. anon, authenticated and
-- service_role keep their explicit grants in public, so the gym app is unaffected.
alter default privileges for role postgres revoke execute on functions from public;
