-- One limit for everything a student can save or change, whichever screen or script it comes from: 120 a minute each.
-- The tighter ones stay where they are: messages, calls, games, reports, superlikes, login.
-- PostgREST runs this before every request. Reading costs nothing: a read can't write, so it leaves on the first line.
create function public.before_request() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid; begin
  if current_setting('transaction_read_only') = 'on' then return; end if;
  me := auth.uid(); if me is null then return; end if;   -- our own server, or someone who can't save anything anyway
  if not public.login_allow('save:' || me || '/60', 120, 60) then
    raise sqlstate 'PGRST' using message = '{"code":"429","message":"slow down"}', detail = '{"status":429,"headers":{"Retry-After":"60"}}'; end if;
end $$;
revoke execute on function public.before_request() from public;
grant execute on function public.before_request() to anon, authenticated, service_role;
do $$ begin if exists (select 1 from pg_roles where rolname = 'authenticator') then alter role authenticator set pgrst.db_pre_request = 'public.before_request'; end if; end $$;
notify pgrst, 'reload config';
