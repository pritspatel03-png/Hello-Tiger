-- Hello Tiger: our own login. Run third, after schema.sql and scale.sql.
-- No Google, no Supabase login. Passwords, codes and sessions live here and only our server can reach them.
do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if; end $$;
create schema login;
revoke all on schema login from public, anon, authenticated;

create table login.accounts (
  id uuid primary key default gen_random_uuid(), email text not null unique check (email ~ '^[a-z]{2}[0-9]{6}@dal\.ca$'),
  pass_hash text, wrong_tries smallint not null default 0, paused_until timestamptz, created_at timestamptz not null default now()
);
create table login.codes (          -- only a keyed hash of each code is kept
  id bigint generated always as identity primary key, email text not null, purpose text not null check (purpose in ('signup', 'login', 'reset', 'delete', 'ticket')),
  code_hash text not null, pending_pass text, tries smallint not null default 0,
  created_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '10 minutes', used_at timestamptz
);
create index on login.codes (email, created_at desc); create index on login.codes (created_at);
create table login.sessions (       -- one row per phone or browser: this is the Devices page
  id uuid primary key default gen_random_uuid(), account uuid not null references login.accounts on delete cascade, device text not null check (char_length(device) <= 60),
  created_at timestamptz not null default now(), last_used_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '60 days',
  ended_at timestamptz, two_step_until timestamptz
);
create index on login.sessions (account, last_used_at desc);
create table login.refresh (        -- each one works once. Using an old one ends the session
  token_hash text primary key, session uuid not null references login.sessions on delete cascade, created_at timestamptz not null default now(), used_at timestamptz
);
create index on login.refresh (session); create index on login.refresh (created_at);
create table login.two_step (account uuid primary key references login.accounts on delete cascade, secret_locked text not null, confirmed_at timestamptz, last_step bigint not null default 0);
create unlogged table login.hits (key text, bucket bigint, n integer not null default 1, primary key (key, bucket));
do $$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'login' loop execute format('alter table login.%I enable row level security', t); end loop; end $$;

-- anyone who already signed up with Supabase's login keeps their account. They log in with a code and pick a new password
insert into login.accounts (id, email, created_at) select id, lower(email), now() from auth.users where lower(email) ~ '^[a-z]{2}[0-9]{6}@dal\.ca$';
delete from public.profiles where id not in (select id from login.accounts);
delete from public.admins where user_id not in (select id from login.accounts);

-- people now belong to our accounts, not to Supabase's
alter table public.profiles drop constraint profiles_id_fkey, add constraint profiles_id_fkey foreign key (id) references login.accounts on delete cascade;
alter table public.admins drop constraint admins_user_id_fkey, add constraint admins_user_id_fkey foreign key (user_id) references login.accounts on delete cascade;

-- true while this key is under its limit
create function public.login_allow(p_key text, p_max integer, p_seconds integer) returns boolean language sql security definer set search_path = '' as $$
  insert into login.hits as h (key, bucket) values (p_key, floor(extract(epoch from now()) / p_seconds)::bigint)
  on conflict (key, bucket) do update set n = h.n + 1 returning n <= p_max $$;

-- says what to email: 'code', 'known' (sign up with an email that already has an account), 'nothing' or 'limit'
create function public.login_start_code(p_email text, p_purpose text, p_hash text, p_pending text default null) returns text language plpgsql security definer set search_path = '' as $$
declare known boolean; begin
  perform pg_advisory_xact_lock(hashtextextended(p_email, 7));   -- two requests at once can't both be "the third"
  if (select count(*) filter (where created_at > now() - interval '15 minutes') >= 3 or count(*) >= 20 from login.codes where email = p_email and purpose <> 'ticket' and created_at > now() - interval '1 day') then return 'limit'; end if;
  known := exists (select 1 from login.accounts where email = p_email);
  -- saved for unknown emails too, so the limits and the timing look the same from outside
  insert into login.codes (email, purpose, code_hash, pending_pass) values (p_email, p_purpose, p_hash, case when p_purpose = 'signup' and not known then p_pending end);
  return case when p_purpose = 'signup' and known then 'known' when p_purpose = 'signup' or known then 'code' else 'nothing' end; end $$;

-- the account if the code is right. The row lock means 100 guesses at once still count as 100
create function public.login_check_code(p_email text, p_purpose text, p_hash text) returns uuid language plpgsql security definer set search_path = '' as $$
declare c login.codes; who uuid; begin
  select * into c from login.codes where email = p_email and purpose = p_purpose order by id desc limit 1 for update;
  if c.id is null or c.used_at is not null or c.expires_at < now() or c.tries >= 5 then return null; end if;
  if c.code_hash <> p_hash then update login.codes set tries = tries + 1 where id = c.id; return null; end if;
  update login.codes set used_at = now(), pending_pass = null where id = c.id;
  if p_purpose = 'signup' then insert into login.accounts (email, pass_hash) values (p_email, c.pending_pass) on conflict (email) do nothing; end if;
  select id into who from login.accounts where email = p_email; return who; end $$;

-- the try is counted BEFORE the password is checked, so guessing in parallel doesn't help
create function public.login_password_begin(p_email text) returns table (account uuid, pass_hash text) language plpgsql security definer set search_path = '' as $$
declare a login.accounts; begin
  select * into a from login.accounts x where x.email = p_email for update;
  if a.id is null or a.paused_until > now() then return; end if;
  if a.wrong_tries >= 5 and a.paused_until is null then update login.accounts x set paused_until = now() + interval '15 minutes', wrong_tries = 0 where x.id = a.id; return; end if;
  update login.accounts x set wrong_tries = case when a.paused_until is null then a.wrong_tries else 0 end + 1, paused_until = null where x.id = a.id;
  return query select a.id, a.pass_hash; end $$;
create function public.login_password_ok(p_account uuid) returns void language sql security definer set search_path = '' as $$
  update login.accounts set wrong_tries = 0, paused_until = null where id = p_account $$;

create function public.login_new_session(p_account uuid, p_refresh text, p_device text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid; begin
  update login.sessions set ended_at = now() where id in (select id from login.sessions where account = p_account and ended_at is null order by last_used_at desc offset 9);
  insert into login.sessions (account, device) values (p_account, left(p_device, 60)) returning id into s;
  insert into login.refresh (token_hash, session) values (p_refresh, s); return s; end $$;
create function public.login_refresh(p_old text, p_new text) returns table (account uuid, session uuid, two_step boolean) language plpgsql security definer set search_path = '' as $$
declare r login.refresh; s login.sessions; begin
  select x.* into s from login.sessions x join login.refresh y on y.session = x.id where y.token_hash = p_old for update of x;
  if s.id is null or s.ended_at is not null or s.expires_at < now() then return; end if;
  select * into r from login.refresh x where x.token_hash = p_old;
  -- an old one coming back means somebody copied it: end the session for both. 30 seconds of grace for a reply lost on bad Wi-Fi
  if r.used_at < now() - interval '30 seconds' then update login.sessions x set ended_at = now() where x.id = s.id; return; end if;
  update login.refresh x set used_at = coalesce(x.used_at, now()) where x.token_hash = p_old;
  insert into login.refresh (token_hash, session) values (p_new, s.id);
  update login.sessions x set last_used_at = now(), expires_at = now() + interval '60 days' where x.id = s.id;
  return query select s.account, s.id, coalesce(s.two_step_until > now(), false); end $$;
create function public.login_live(p_account uuid, p_session uuid) returns boolean language sql security definer set search_path = '' as $$
  select exists (select 1 from login.sessions where id = p_session and account = p_account and ended_at is null and expires_at > now()) $$;
create function public.login_devices(p_account uuid) returns table (id uuid, device text, created_at timestamptz, last_used_at timestamptz) language sql security definer set search_path = '' as $$
  select id, device, created_at, last_used_at from login.sessions where account = p_account and ended_at is null and expires_at > now() order by last_used_at desc $$;
-- p_session null ends every device. The push tokens go too, or a logged-out phone keeps buzzing
create function public.login_end(p_account uuid, p_session uuid default null) returns void language plpgsql security definer set search_path = '' as $$ begin
  update login.sessions set ended_at = now() where account = p_account and ended_at is null and (p_session is null or id = p_session);
  if p_session is null then delete from public.push_tokens where user_id = p_account; end if; end $$;

create function public.login_ticket(p_account uuid, p_hash text) returns void language sql security definer set search_path = '' as $$
  insert into login.codes (email, purpose, code_hash) select email, 'ticket', p_hash from login.accounts where id = p_account $$;
create function public.login_new_password(p_ticket text, p_pass text) returns uuid language plpgsql security definer set search_path = '' as $$
declare who uuid; begin
  update login.codes c set used_at = now() from login.accounts a where c.purpose = 'ticket' and c.code_hash = p_ticket and c.used_at is null and c.expires_at > now() and a.email = c.email returning a.id into who;
  if who is null then return null; end if;
  update login.accounts set pass_hash = p_pass, wrong_tries = 0, paused_until = null where id = who;
  perform public.login_end(who); return who; end $$;
create function public.login_delete(p_account uuid) returns void language sql security definer set search_path = '' as $$
  delete from login.codes where email = (select email from login.accounts where id = p_account); delete from login.accounts where id = p_account $$;
-- the new form: interested or not, name, Dal email, age, phone. The old table had other questions
drop table public.interest;
create table public.interest (        -- server only. Accounts are made in the app, never here
  email text primary key check (email ~ '^[a-z]{2}[0-9]{6}@dal\.ca$'), first_name text not null check (char_length(first_name) between 1 and 24),
  want text not null check (want in ('yes', 'maybe')), age smallint not null check (age between 18 and 99), device text not null check (device in ('iphone', 'android', 'other')),
  agreed_at timestamptz not null default now(), confirm_hash text unique, confirmed_at timestamptz, created_at timestamptz not null default now()
);
create table public.not_interested (day date primary key default current_date, n integer not null default 1);  -- only a count, never who
alter table public.interest enable row level security; alter table public.not_interested enable row level security;
revoke all on public.interest, public.not_interested from anon, authenticated;
-- the home page form. A second try sends a new link but never changes what a confirmed person wrote
create function public.login_interest(p_email text, p_name text, p_want text, p_age integer, p_device text, p_hash text) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  insert into public.interest as i (email, first_name, want, age, device, confirm_hash) values (p_email, p_name, p_want, p_age, p_device, p_hash)
  on conflict (email) do update set first_name = excluded.first_name, want = excluded.want, age = excluded.age, device = excluded.device, confirm_hash = excluded.confirm_hash, created_at = now() where i.confirmed_at is null; return found; end $$;
create function public.login_interest_confirm(p_hash text) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  update public.interest set confirmed_at = now(), confirm_hash = null where confirm_hash = p_hash and created_at > now() - interval '7 days'; return found; end $$;
create function public.login_interest_no() returns void language sql security definer set search_path = '' as $$ insert into public.not_interested as x default values on conflict (day) do update set n = x.n + 1 $$;
create function public.login_email(p_account uuid) returns text language sql security definer set search_path = '' as $$ select email from login.accounts where id = p_account $$;

-- authenticator app, for admins only
create function public.login_two_step_get(p_account uuid) returns table (secret_locked text, confirmed boolean) language sql security definer set search_path = '' as $$
  select t.secret_locked, t.confirmed_at is not null from login.two_step t join public.admins a on a.user_id = t.account where t.account = p_account $$;
create function public.login_two_step_save(p_account uuid, p_secret text) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  if not exists (select 1 from public.admins where user_id = p_account) then return false; end if;
  insert into login.two_step as t (account, secret_locked) values (p_account, p_secret) on conflict (account) do update set secret_locked = excluded.secret_locked where t.confirmed_at is null;
  return found; end $$;
-- each number works once
create function public.login_two_step_pass(p_account uuid, p_session uuid, p_step bigint) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  update login.two_step set last_step = p_step, confirmed_at = coalesce(confirmed_at, now()) where account = p_account and last_step < p_step; if not found then return false; end if;
  update login.sessions set two_step_until = now() + interval '8 hours' where id = p_session and account = p_account and ended_at is null; return found; end $$;

-- every night
create function public.login_tidy() returns void language sql security definer set search_path = '' as $$
  delete from login.codes where created_at < now() - interval '2 days';
  delete from public.interest where confirmed_at is null and created_at < now() - interval '7 days';
  delete from login.refresh where used_at < now() - interval '7 days';
  delete from login.sessions where ended_at < now() - interval '30 days' or expires_at < now();
  delete from login.hits where bucket < floor(extract(epoch from now() - interval '1 day') / 600)::bigint and key like '%/600' $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'login\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f); execute format('grant execute on function %s to service_role', f);
  end loop; end $$;

-- ---------- what used to read Supabase's own login ----------
-- LOGIN.md says to switch that login off. If someone forgets, this still stops strangers making accounts there
drop trigger dal_only on auth.users; drop trigger not_banned on auth.users;
drop function private.dal_only(); drop function private.not_banned(); drop table private.allowed_emails;
create function private.no_sign_up_here() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'Accounts are made in the app'; end $$;
create trigger no_sign_up_here before insert on auth.users for each row execute function private.no_sign_up_here();

-- banned people, and anyone after the doors close, get "that code didn't work": it never says why
alter table public.app_config add column signups_close timestamptz not null default '2027-02-10T23:59:59-04:00';
create function private.may_join() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.banned where hash = private.email_hash(new.email)) or now() > (select signups_close from public.app_config) then return null; end if;
  return new;
end $$;
create trigger may_join before insert on login.accounts for each row execute function private.may_join();

drop function public.delete_me(); -- login_delete does this, after checking the password or a code
drop function public.hit(text, integer); drop table private.hits; -- login_allow does this
create or replace function public.admin_close_report(rid uuid, action text, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid; begin
  perform private.require_admin();
  if action not in ('nothing', 'suspended', 'banned') then raise exception 'not available'; end if;
  select r.about into who from public.reports r where r.id = rid;
  perform private.log('report: ' || action, who, reason);
  update public.reports set closed_at = now() where id = rid;
  if action <> 'nothing' and who is not null then
    update public.profiles set status = action::public.account_status where id = who;
    delete from public.push_tokens where user_id = who;
    delete from public.calendar_shares where owner = who or viewer = who;
    if action = 'banned' then insert into private.banned select private.email_hash(a.email) from login.accounts a where a.id = who on conflict do nothing; end if;
  end if;
end $$;
create or replace function public.add_crush(email text) returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); e text := lower(trim(email)); n integer; begin
  if not private.is_active(me) or e !~ '^[a-z]{2}[0-9]{6}@dal\.ca$' or e = (select a.email from login.accounts a where a.id = me) then raise exception 'not available'; end if;
  perform 1 from public.profiles where id = me for update;
  select count(*) into n from public.crushes where from_user = me;
  if n >= 3 then raise exception 'You have used all three'; end if;
  insert into public.crushes values (me, private.email_hash(e)) on conflict do nothing;
  return (select count(*) from public.crushes where from_user = me);
end $$;
-- each email is hashed once, not once per pair
create or replace function private.mutual_crushes() returns jsonb language sql stable security definer set search_path = '' as $$
  with people as materialized (select a.id, private.email_hash(a.email) as hash from login.accounts a where exists (select 1 from public.crushes where from_user = a.id))
  select coalesce(jsonb_agg(jsonb_build_array(p.id, q.id)), '[]')
  from public.crushes c join people p on p.id = c.from_user join people q on q.hash = c.target_hash
  join public.crushes d on d.from_user = q.id and d.target_hash = p.hash where p.id < q.id $$;
-- one array each, because the web API cuts long lists off at its row limit
drop function public.admin_push_tokens(); drop function public.admin_match_emails();
create function public.admin_push_tokens() returns text[] language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return array(select t.token from public.push_tokens t join public.private_details d on d.user_id = t.user_id and 'match' = any (d.alerts)
    where private.is_active(t.user_id) and exists (select 1 from public.matches m where m.released_at is not null and t.user_id in (m.a, m.b)));
end $$;
create function public.admin_match_emails() returns text[] language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log('match-day email', null, 'match day');
  return array(select a.email from login.accounts a join public.profiles p on p.id = a.id and p.status = 'active'
    where exists (select 1 from public.matches m where m.released_at is not null and a.id in (m.a, m.b)) order by a.email);
end $$;
alter table public.private_details add column alerts text[] not null default '{match,mutual,chat}' check (alerts <@ array['match', 'mutual', 'chat', 'events'] and cardinality(alerts) <= 4);
revoke execute on function private.no_sign_up_here(), private.may_join() from public, anon, authenticated;
revoke execute on function public.admin_push_tokens(), public.admin_match_emails() from public, anon;
grant execute on function public.admin_push_tokens(), public.admin_match_emails() to authenticated;
