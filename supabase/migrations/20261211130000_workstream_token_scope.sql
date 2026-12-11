-- Token scopes. A token set as a network secret on a SHARED (organization)
-- cloud environment is injected into every member's sessions, so it must not
-- be able to read the owner's session list. 'report' tokens can only call
-- workstream_report (add / update a session row); 'full' tokens (the desktop
-- note, the PC hook, the personal Default environment) can also read the feed,
-- dismiss rows and add web chats.
alter table public.workstream_tokens
  add column scope text not null default 'full' check (scope in ('full', 'report'));

create or replace function public.workstream_token_full(p_token text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_token is not null
     and length(p_token) between 32 and 200
     and exists (
       select 1 from public.workstream_tokens
       where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
         and revoked_at is null
         and scope = 'full'
     );
$$;

revoke all on function public.workstream_token_full(text) from public;
revoke execute on function public.workstream_token_full(text) from anon, authenticated;

create or replace function public.workstream_feed(p_token text)
returns setof public.workstreams
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.workstream_token_full(public.workstream_request_token(p_token)) then
    raise exception 'invalid workstream token' using errcode = '28000';
  end if;
  return query
    select * from public.workstreams
    where deleted_at is null
      and type in ('code_cli', 'web_chat')
      and updated_at > now() - interval '7 days'
    order by updated_at desc
    limit 200;
end;
$$;

create or replace function public.workstream_dismiss(p_token text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.workstream_token_full(public.workstream_request_token(p_token)) then
    raise exception 'invalid workstream token' using errcode = '28000';
  end if;
  update public.workstreams
  set deleted_at = now(), updated_at = now()
  where id = p_id and deleted_at is null;
end;
$$;

create or replace function public.workstream_add_web(
  p_token text,
  p_id uuid,
  p_title text,
  p_url text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.workstream_token_full(public.workstream_request_token(p_token)) then
    raise exception 'invalid workstream token' using errcode = '28000';
  end if;
  if p_title is null or length(trim(p_title)) = 0 or length(p_title) > 300
     or length(coalesce(p_url, '')) > 500
     or (p_url is not null and p_url !~* '^https?://') then
    raise exception 'invalid web chat' using errcode = '22023';
  end if;
  insert into public.workstreams (id, title, type, status, source_id, last_action, metadata, client_id)
  values (
    p_id,
    trim(p_title),
    'web_chat',
    'in_progress',
    null,
    'Added from sticky note',
    case when p_url is null then '{}'::jsonb else jsonb_build_object('url', p_url) end,
    p_id
  );
  return p_id;
end;
$$;
