-- What went wrong, for the admin's "Is it working?" page. Only where and what kind and how often: never who, and never the words of an error, which can hold an email.
create table public.problems (day date not null default private.halifax(), place text not null check (char_length(place) <= 60), what text not null check (char_length(what) <= 60),
  times integer not null default 1, last_at timestamptz not null default now(), primary key (day, place, what));
create table public.jobs (name text primary key check (char_length(name) <= 20), done_at timestamptz not null default now(), failed text not null default '' check (char_length(failed) <= 200));   -- when the clean-up and the backup last ran

create function private.note_problem(p_place text, p_what text, room integer) returns void language plpgsql security definer set search_path = '' as $$
declare w text := case when p_what ~ '^[A-Za-z0-9_ ]{1,40}$' then p_what else 'other' end; d date := private.halifax(); begin
  if p_place !~ '^[a-zA-Z0-9 /_()\[\].-]{1,60}$' then return; end if;
  update public.problems set times = least(times, 1000000) + 1, last_at = now() where day = d and place = p_place and what = w;
  if not found and (select count(*) from public.problems where day = d and (place like 'app %') = (p_place like 'app %')) < room then
    insert into public.problems (day, place, what) values (d, p_place, w) on conflict do nothing;
    delete from public.problems where day < d - 30;
  end if;
end $$;
create function public.problem(p_place text, p_what text) returns void language sql security definer set search_path = '' as $$ select private.note_problem('site ' || p_place, p_what, 200) $$;
-- phones report their own, in a space of their own, so a changed app can fill only that
create function public.app_problem(p_place text, p_what text) returns void language sql security definer set search_path = '' as $$ select private.note_problem('app ' || p_place, p_what, 100) where (select auth.uid()) is not null $$;
create function public.job_done(p_name text, p_failed text) returns void language sql security definer set search_path = '' as $$
  insert into public.jobs (name, failed) values (p_name, left(p_failed, 200)) on conflict (name) do update set done_at = now(), failed = excluded.failed $$;

create function public.admin_health() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('db_mb', pg_database_size(current_database()) / 1048576,
    'files_mb', (select round(coalesce(sum((to_jsonb(o) -> 'metadata' ->> 'size')::bigint), 0) / 1048576) from storage.objects o),
    'jobs', (select coalesce(jsonb_object_agg(name, jsonb_build_object('at', done_at, 'failed', failed)), '{}') from public.jobs),
    'problems', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select place, what, sum(times) as times, max(last_at) as last_at from public.problems where day > private.halifax() - 7 group by 1, 2 order by max(last_at) desc limit 50) x));
end $$;

-- As before, but an empty database never means "every file is unused": that is what a deleted or half-restored database looks like
alter function public.unused_files() rename to every_unused_file;
alter function public.every_unused_file() set schema private;
create function public.unused_files() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from login.accounts) then private.every_unused_file() else '[]' end $$;

-- Expo didn't take these phones' alerts: put them back in line, unless they were seen or are an hour old
create function public.alerts_back(p_tokens text[]) returns void language sql security definer set search_path = '' as $$
  update public.alerts set pushed_at = null where pushed_at > now() - interval '2 minutes' and created_at > now() - interval '1 hour' and seen_at is null
    and user_id in (select user_id from public.push_tokens where token = any (p_tokens)) $$;

alter table public.problems enable row level security; alter table public.jobs enable row level security;
revoke all on public.problems, public.jobs from anon, authenticated;
revoke execute on function private.note_problem(text, text, integer), private.every_unused_file(), public.problem(text, text), public.job_done(text, text), public.alerts_back(text[]), public.unused_files(), public.app_problem(text, text), public.admin_health() from public, anon, authenticated;
grant execute on function public.problem(text, text), public.job_done(text, text), public.alerts_back(text[]), public.unused_files() to service_role;
grant execute on function public.app_problem(text, text), public.admin_health() to authenticated;
