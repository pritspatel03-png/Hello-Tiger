-- Hello Tiger database. Run as one migration in Supabase.
-- Rule: every table has row level security, and anything sensitive changes only through a function.

create type public.account_status as enum ('active', 'paused', 'suspended', 'banned');
create type public.share_level as enum ('free_times', 'everything');

-- ---------- people ----------
-- What a match may see
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 24),
  faculty text not null, year text not null,
  verified boolean not null default false,
  status public.account_status not null default 'active',
  created_at timestamptz not null default now()
);
-- What only you may see. Kept apart so a mistake in one query can't leak it
create table public.private_details (
  user_id uuid primary key references public.profiles on delete cascade,
  gender text, wants text[] not null default '{}', hoping_for text,
  adult_confirmed_at timestamptz not null, contact text check (char_length(contact) <= 80)
);
create table public.prompts (
  user_id uuid references public.profiles on delete cascade, slot smallint check (slot between 1 and 3),
  question text not null, answer text not null check (char_length(answer) between 1 and 160), primary key (user_id, slot)
);
create table public.answers (
  user_id uuid references public.profiles on delete cascade, question_id smallint,
  value smallint not null check (value between 0 and 9), weight smallint not null default 1 check (weight between 0 and 3), primary key (user_id, question_id)
);

-- ---------- matches ----------
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.profiles on delete cascade, b uuid not null references public.profiles on delete cascade,
  reasons text[] not null default '{}',
  released_at timestamptz, expires_at timestamptz,
  a_yes boolean, b_yes boolean,
  mutual_at timestamptz, ended_at timestamptz,
  check (a < b), unique (a, b)
);
create index on public.matches (a); create index on public.matches (b);
create table public.blocks (
  blocker uuid references public.profiles on delete cascade, blocked uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (blocker, blocked)
);

-- ---------- chat and games ----------
create table public.messages (
  id bigint generated always as identity primary key, match_id uuid not null references public.matches on delete cascade,
  sender uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('text', 'gif', 'song', 'voice', 'drawing', 'plan')),
  body text not null check (char_length(body) between 1 and 1000), created_at timestamptz not null default now()
);
create index on public.messages (match_id, created_at desc);
create table public.game_answers (
  match_id uuid references public.matches on delete cascade, game text, round smallint,
  user_id uuid references public.profiles on delete cascade, answer text not null check (char_length(answer) <= 300), primary key (match_id, game, round, user_id)
);

create table public.wheel_ideas (     -- the date wheel: each person adds their own, 10 at most together
  id uuid primary key default gen_random_uuid(), match_id uuid not null references public.matches on delete cascade,
  user_id uuid not null references public.profiles on delete cascade, idea text not null check (char_length(trim(idea)) between 2 and 18), created_at timestamptz not null default now()
);
create unique index on public.wheel_ideas (match_id, lower(trim(idea)));
create table public.wheel_spins (     -- the server picks, so both phones land on the same idea
  match_id uuid primary key references public.matches on delete cascade, idea text not null, idea_by uuid not null references public.profiles on delete cascade,
  spun_by uuid not null references public.profiles on delete cascade, at timestamptz not null default now()
);

create table public.half_photos (     -- Half a photo: each phone shows a code, the other person types it
  match_id uuid references public.matches on delete cascade, user_id uuid references public.profiles on delete cascade,
  code text not null, expires_at timestamptz not null, tries smallint not null default 0, joined_at timestamptz, primary key (match_id, user_id)
);
create table public.rope_teams (      -- shown on the board only when both people said yes
  match_id uuid primary key references public.matches on delete cascade, name text not null check (name ~ '^[A-Za-z0-9 ]{3,18}$'), approved boolean not null default false,
  a_ok boolean not null default false, b_ok boolean not null default false, best integer not null default 0 check (best between 0 and 100000)
);

-- ---------- calendar ----------
create table public.events (          -- everyone sees these once approved
  id uuid primary key default gen_random_uuid(), title text not null check (char_length(title) <= 80), place text not null,
  starts_at timestamptz not null, link text check (link ~ '^https://'), source text not null default 'admin',
  suggested_by uuid references public.profiles on delete set null, approved_at timestamptz
);
create table public.busy_times (      -- private. No titles are ever stored from a connected calendar
  id bigint generated always as identity primary key, user_id uuid not null references public.profiles on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null, label text check (char_length(label) <= 60), check (ends_at > starts_at)
);
create table public.calendar_shares ( -- one person at a time, and it runs out
  owner uuid primary key references public.profiles on delete cascade, viewer uuid not null references public.profiles on delete cascade,
  level public.share_level not null, expires_at timestamptz not null check (expires_at <= now() + interval '8 days')
);

-- ---------- safety and admin ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(), reporter uuid references public.profiles on delete set null,
  about uuid references public.profiles on delete set null, reason text not null, details text check (char_length(details) <= 2000),
  message_ids bigint[] not null default '{}', created_at timestamptz not null default now(), closed_at timestamptz
);
create table public.push_tokens (     -- one row per phone. Deleted on log out
  token text primary key, user_id uuid not null references public.profiles on delete cascade, updated_at timestamptz not null default now()
);
create table public.app_config (id boolean primary key default true check (id), min_version text not null default '1.0.0', closed_message text);  -- lets you force an update or close the app
insert into public.app_config default values;
create table public.admins (user_id uuid primary key references auth.users on delete cascade);
create table public.admin_log (id bigint generated always as identity primary key, admin uuid not null, action text not null, target uuid, reason text not null, at timestamptz not null default now());
create table public.interest (        -- home page form, server only. Accounts are made in the app, never here
  email text primary key check (email ~ '^[a-z]{2}[0-9]{6}@dal\.ca$'), first_name text not null check (char_length(first_name) between 1 and 24),
  want text not null check (want in ('yes', 'maybe')), age smallint not null check (age between 18 and 99), device text not null check (device in ('iphone', 'android', 'other')),
  agreed_at timestamptz not null default now(), confirm_hash text unique, confirmed_at timestamptz, created_at timestamptz not null default now()
);
create table public.not_interested (day date primary key default current_date, n integer not null default 1);  -- only a count, never who
create table public.crushes (         -- server only. Hash uses a secret key, see SECURITY.md
  from_user uuid references public.profiles on delete cascade, target_hash text not null, primary key (from_user, target_hash)
);

-- ---------- helpers ----------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create function private.blocked(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = x and blocked = y) or (blocker = y and blocked = x)) $$;
create function private.is_active(x uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = x and status = 'active') $$;
-- may I see this person at all? Only a released, unfinished, unblocked match
create function private.can_see(other uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_active((select auth.uid())) and private.is_active(other) and not private.blocked((select auth.uid()), other) and exists (
    select 1 from public.matches m where m.released_at <= now() and m.ended_at is null
      and ((m.a = (select auth.uid()) and m.b = other) or (m.b = (select auth.uid()) and m.a = other))) $$;
-- may I talk in this match? Only after both said yes
create function private.can_talk(mid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_active((select auth.uid())) and exists (
    select 1 from public.matches m where m.id = mid and m.mutual_at is not null and m.ended_at is null
      and (select auth.uid()) in (m.a, m.b) and private.is_active(m.a) and private.is_active(m.b) and not private.blocked(m.a, m.b)) $$;
create function private.answered(mid uuid, g text, r smallint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_answers where match_id = mid and game = g and round = r and user_id = (select auth.uid())) $$;
-- admin needs the admins table AND a login with two-step on
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid())) and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' $$;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- what the app calls ----------
-- my matches, without ever showing "they said no" or "they said yes first"
create function public.my_matches() returns table (id uuid, other uuid, reasons text[], expires_at timestamptz, my_answer boolean, mutual boolean) language sql stable security definer set search_path = '' as $$
  select m.id, case when m.a = u.id then m.b else m.a end, m.reasons, m.expires_at, case when m.a = u.id then m.a_yes else m.b_yes end, m.mutual_at is not null
  from public.matches m, (select auth.uid() as id) u
  where u.id in (m.a, m.b) and m.released_at <= now() and m.ended_at is null and private.is_active(u.id) and not private.blocked(m.a, m.b)
    and (m.mutual_at is not null or m.expires_at > now()) $$;
-- say yes or no. The row lock stops two taps at the same moment from missing each other
create function public.respond(mid uuid, yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.matches; me uuid := auth.uid(); begin
  select * into m from public.matches where id = mid for update;
  if m.id is null or me is null or me not in (m.a, m.b) or m.released_at is null or m.released_at > now() or m.expires_at < now() or m.ended_at is not null
    or not private.is_active(me) or private.blocked(m.a, m.b) then raise exception 'not available'; end if;
  if (me = m.a and m.a_yes is not null) or (me = m.b and m.b_yes is not null) then raise exception 'already answered'; end if;
  if me = m.a then m.a_yes := yes; else m.b_yes := yes; end if;
  update public.matches set a_yes = m.a_yes, b_yes = m.b_yes, mutual_at = case when m.a_yes and m.b_yes then now() end where id = mid;
  return coalesce(m.a_yes and m.b_yes, false); end $$;
create function public.block_user(who uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); begin
  if me is null or who = me then raise exception 'not available'; end if;
  insert into public.blocks (blocker, blocked) values (me, who) on conflict do nothing;
  update public.matches set ended_at = now() where a = least(me, who) and b = greatest(me, who);
  delete from public.calendar_shares where (owner = me and viewer = who) or (owner = who and viewer = me); end $$;
-- a match's shared week: labels only if they chose to share everything
create function public.shared_week(from_user uuid) returns table (starts_at timestamptz, ends_at timestamptz, label text) language sql stable security definer set search_path = '' as $$
  select b.starts_at, b.ends_at, case when s.level = 'everything' then b.label end
  from public.calendar_shares s join public.busy_times b on b.user_id = s.owner
  where s.owner = from_user and s.viewer = (select auth.uid()) and s.expires_at > now() and private.can_see(from_user) and b.starts_at < now() + interval '14 days' $$;
create function public.add_idea(mid uuid, idea text) returns uuid language plpgsql security definer set search_path = '' as $$
declare n integer; new_id uuid; begin
  if not private.can_talk(mid) then raise exception 'not available'; end if;
  perform 1 from public.matches where id = mid for update;   -- so two people adding at once can't pass 10
  select count(*) into n from public.wheel_ideas where match_id = mid; if n >= 10 then raise exception 'wheel is full'; end if;
  insert into public.wheel_ideas (match_id, user_id, idea) values (mid, auth.uid(), trim(add_idea.idea)) returning id into new_id; return new_id; end $$;
-- whose: 'both', 'mine' or 'theirs'
create function public.spin_wheel(mid uuid, whose text default 'both') returns text language plpgsql security definer set search_path = '' as $$
declare w public.wheel_ideas; me uuid := auth.uid(); begin
  if not private.can_talk(mid) or whose not in ('both', 'mine', 'theirs') then raise exception 'not available'; end if;
  select * into w from public.wheel_ideas where match_id = mid and (whose = 'both' or (whose = 'mine') = (user_id = me)) order by random() limit 1;
  if w.id is null then raise exception 'no ideas yet'; end if;
  insert into public.wheel_spins values (mid, w.idea, w.user_id, me, now()) on conflict (match_id) do update set idea = excluded.idea, idea_by = excluded.idea_by, spun_by = excluded.spun_by, at = excluded.at;
  return w.idea; end $$;
create function public.start_half(mid uuid) returns text language plpgsql volatile security definer set search_path = '' as $$
declare c text := lpad((floor(random() * 10000))::int::text, 4, '0'); begin
  if not private.can_talk(mid) then raise exception 'not available'; end if;
  insert into public.half_photos (match_id, user_id, code, expires_at) values (mid, auth.uid(), c, now() + interval '10 minutes')
  on conflict (match_id, user_id) do update set code = excluded.code, expires_at = excluded.expires_at where public.half_photos.expires_at < now();   -- a new code only when the old one ran out, so tries can't be reset
  select code into c from public.half_photos where match_id = mid and user_id = auth.uid(); return c; end $$;
-- five tries per ten minutes. Returns false for a wrong code, so the try is counted
create function public.join_half(mid uuid, their_code text) returns boolean language plpgsql security definer set search_path = '' as $$
declare h public.half_photos; begin
  if not private.can_talk(mid) then raise exception 'not available'; end if;
  select * into h from public.half_photos where match_id = mid and user_id <> auth.uid() for update;
  if h.code is null or h.expires_at < now() or h.tries >= 5 then return false; end if;
  if h.code <> their_code then update public.half_photos set tries = tries + 1 where match_id = mid and user_id = h.user_id; return false; end if;
  update public.half_photos set joined_at = now() where match_id = mid; return true; end $$;
create function public.rope_team(mid uuid, team_name text, show_us boolean) returns void language plpgsql security definer set search_path = '' as $$
declare first boolean; begin
  if not private.can_talk(mid) then raise exception 'not available'; end if;
  select a = auth.uid() into first from public.matches where id = mid;
  insert into public.rope_teams (match_id, name) values (mid, team_name) on conflict (match_id) do nothing;
  -- a new name needs a fresh yes from both, and a fresh look by a person
  update public.rope_teams set approved = approved and name = team_name, a_ok = case when first then show_us else a_ok and name = team_name end, b_ok = case when first then b_ok and name = team_name else show_us end, name = team_name where match_id = mid; end $$;
create function public.rope_board() returns table (place bigint, name text, best integer) language sql stable security definer set search_path = '' as $$
  select row_number() over (order by t.best desc), t.name, t.best from public.rope_teams t where t.a_ok and t.b_ok and t.approved and private.is_active((select auth.uid())) order by t.best desc limit 50 $$;
create function public.save_push_token(t text) returns void language sql security definer set search_path = '' as $$
  insert into public.push_tokens (token, user_id) select t, (select auth.uid()) where private.is_active((select auth.uid())) and char_length(t) < 200
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now() $$;
create function public.suggest_event(title text, place text, starts_at timestamptz) returns void language sql security definer set search_path = '' as $$
  insert into public.events (title, place, starts_at, source, suggested_by) select title, place, starts_at, 'student', (select auth.uid()) where private.is_active((select auth.uid())) $$;
-- release is a person pressing a button, with two-step login, and it is logged
create function public.admin_release(reason text) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; begin
  if not private.is_admin() then raise exception 'not available'; end if;
  update public.matches set released_at = now(), expires_at = now() + interval '48 hours' where released_at is null; get diagnostics n = row_count;
  insert into public.admin_log (admin, action, reason) values (auth.uid(), 'release ' || n, reason); return n; end $$;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_matches(), public.respond(uuid, boolean), public.block_user(uuid), public.shared_week(uuid), public.add_idea(uuid, text), public.spin_wheel(uuid, text), public.save_push_token(text), public.start_half(uuid), public.join_half(uuid, text), public.rope_team(uuid, text, boolean), public.rope_board(), public.suggest_event(text, text, timestamptz), public.admin_release(text) to authenticated;

-- ---------- lock everything, then open the minimum ----------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;

grant select on public.profiles, public.prompts, public.messages, public.events, public.blocks, public.busy_times, public.calendar_shares, public.private_details, public.answers, public.game_answers to authenticated;
grant insert (id, first_name, faculty, year), update (first_name, faculty, year) on public.profiles to authenticated;   -- never verified or status
grant insert, update on public.private_details to authenticated;
grant insert, update, delete on public.prompts, public.answers, public.calendar_shares to authenticated;
grant insert (match_id, sender, kind, body) on public.messages to authenticated;
grant insert on public.game_answers to authenticated;
grant select, delete on public.wheel_ideas to authenticated;
grant select on public.wheel_spins to authenticated;
grant select on public.app_config to anon, authenticated;
grant insert, delete on public.busy_times to authenticated;
grant insert (reporter, about, reason, details, message_ids) on public.reports to authenticated;

create policy "me or my match" on public.profiles for select to authenticated using (id = (select auth.uid()) or private.can_see(id));
create policy "make mine" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "edit mine" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "only me" on public.private_details for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "only me" on public.answers for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "read mine or my match" on public.prompts for select to authenticated using (user_id = (select auth.uid()) or private.can_see(user_id));
create policy "write mine" on public.prompts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change mine" on public.prompts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove mine" on public.prompts for delete to authenticated using (user_id = (select auth.uid()));
create policy "in the chat" on public.messages for select to authenticated using (private.can_talk(match_id));
create policy "send as me" on public.messages for insert to authenticated with check (sender = (select auth.uid()) and private.can_talk(match_id));
create policy "my blocks" on public.blocks for select to authenticated using (blocker = (select auth.uid()));
create policy "approved" on public.events for select to authenticated using (approved_at is not null);
create policy "only me" on public.busy_times for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "my share" on public.calendar_shares for select to authenticated using (owner = (select auth.uid()));
create policy "share with a mutual match" on public.calendar_shares for insert to authenticated with check (owner = (select auth.uid()) and exists (
  select 1 from public.my_matches() m where m.other = viewer and m.mutual));
create policy "stop sharing" on public.calendar_shares for delete to authenticated using (owner = (select auth.uid()));
-- you see the other answer only once yours is in
create policy "after I answered" on public.game_answers for select to authenticated using (user_id = (select auth.uid()) or (private.can_talk(match_id) and private.answered(match_id, game, round)));
create policy "answer as me" on public.game_answers for insert to authenticated with check (user_id = (select auth.uid()) and private.can_talk(match_id));
create policy "our wheel" on public.wheel_ideas for select to authenticated using (private.can_talk(match_id));
create policy "take off mine" on public.wheel_ideas for delete to authenticated using (user_id = (select auth.uid()) and private.can_talk(match_id));
create policy "our spin" on public.wheel_spins for select to authenticated using (private.can_talk(match_id));
create policy "anyone" on public.app_config for select to anon, authenticated using (true);
create policy "report as me" on public.reports for insert to authenticated with check (reporter = (select auth.uid()) and about <> (select auth.uid()));
-- matches, interest, crushes, admins and admin_log have no policy on purpose: only server code and the functions below reach them.
