-- Your week, shared person by person. Free times you mark by hand. Dates that go into your own Google Calendar.

-- ---------- one share per person I pick ----------
alter table public.calendar_shares drop constraint calendar_shares_pkey, add primary key (owner, viewer);   -- the index on viewer is already there
comment on table public.calendar_shares is 'Off until the owner turns it on for one person. Runs out on Sunday';
create function private.my_mutual() returns setof uuid language sql stable security definer set search_path = '' as $$
  select case when m.a = (select auth.uid()) then m.b else m.a end from public.matches m where m.id = any (array(select private.my_chats())) $$;
revoke execute on function private.my_mutual() from public, anon;
grant execute on function private.my_mutual() to authenticated;
-- mutual, not ended, not blocked. One row each, so nobody can have more shares than matches
alter policy "share with a mutual match" on public.calendar_shares with check (owner = (select auth.uid()) and viewer = any (array(select private.my_mutual())));
-- however a match ends, both shares end with it
create function private.end_shares() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  delete from public.calendar_shares where (owner = new.a and viewer = new.b) or (owner = new.b and viewer = new.a); return null; end $$;
revoke execute on function private.end_shares() from public, anon, authenticated;
create trigger end_shares after update of ended_at on public.matches for each row when (old.ended_at is null and new.ended_at is not null) execute function private.end_shares();

-- ---------- a time I marked free by hand ----------
create table public.free_times (      -- wins over my usual week and a connected calendar. Something I add later wins over this
  user_id uuid references public.profiles on delete cascade, day date, part smallint check (part between 0 and 2),
  past bigint not null, primary key (user_id, day, part)   -- past: the newest busy time when I marked it
);
alter table public.free_times enable row level security;
revoke all on public.free_times from anon, authenticated;
grant select on public.free_times to authenticated;   -- written only by set_busy()
create policy "only me" on public.free_times for select to authenticated using (user_id = (select auth.uid()));
create or replace function private.week_of(who uuid) returns table (day date, part smallint, free boolean, label text, marked boolean) language sql stable security definer set search_path = '' as $$
  select d.day, p.part::smallint,
    f.day is not null or (b.id is null and coalesce(((extract(isodow from d.day)::int - 1) * 3 + p.part)::smallint = any (pd.free_slots), false)),
    case when f.day is null then b.label end, f.day is null and b.id is not null
  from (select (now() at time zone 'America/Halifax')::date + n as day from generate_series(0, 6) n) d
  cross join (values (0, 9, 17), (1, 17, 21), (2, 21, 24)) as p(part, h1, h2)
  left join public.private_details pd on pd.user_id = who
  cross join lateral (select max(t.id) as id, max(t.id) filter (where t.source = 'me') as mine, (array_agg(t.label order by t.starts_at) filter (where t.label is not null))[1] as label from public.busy_times t where t.user_id = who
    and t.starts_at < (d.day + p.h2 * interval '1 hour') at time zone 'America/Halifax' and t.ends_at > (d.day + p.h1 * interval '1 hour') at time zone 'America/Halifax') b
  left join public.free_times f on f.user_id = who and f.day = d.day and f.part = p.part and f.past >= coalesce(b.mine, 0)
  order by 1, 2 $$;
create or replace function public.set_busy(d date, p smallint, busy boolean, what text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t0 timestamptz; t1 timestamptz; today date := (now() at time zone 'America/Halifax')::date; begin
  if not private.is_active(me) or p not between 0 and 2 or d not between today and today + 6 then raise exception 'not available'; end if;
  t0 := (d + (array[9, 17, 21])[p + 1] * interval '1 hour') at time zone 'America/Halifax';
  t1 := (d + (array[17, 21, 24])[p + 1] * interval '1 hour') at time zone 'America/Halifax';
  delete from public.busy_times where user_id = me and source = 'me' and starts_at >= t0 and ends_at <= t1;
  delete from public.free_times f where f.user_id = me and (f.day < today or (f.day = d and f.part = p));
  if busy then insert into public.busy_times (user_id, starts_at, ends_at, label) values (me, t0, t1, nullif(trim(what), ''));
  else insert into public.free_times select me, d, p, coalesce((select max(id) from public.busy_times where user_id = me), 0)
    where not (select w.free from private.week_of(me) w where w.day = d and w.part = p); end if;
end $$;

-- ---------- dates in Google Calendar ----------
-- own_calendar is one we made there. Google lets us touch that one only, never their other events
alter table public.calendar_links add column auto boolean not null default false, add column own_calendar text check (char_length(own_calendar) <= 300);
create table public.calendar_dates (  -- server only. Which dates are in whose calendar, so each goes in once and can be taken out
  user_id uuid references public.profiles on delete cascade, message_id bigint references public.messages on delete cascade, primary key (user_id, message_id)
);
create index calendar_dates_message on public.calendar_dates (message_id);
alter table public.calendar_dates enable row level security;
revoke all on public.calendar_dates from anon, authenticated;
drop function public.my_calendars();
create function public.my_calendars() returns table (kind text, synced_at timestamptz, auto boolean) language sql stable security definer set search_path = '' as $$
  select kind, synced_at, auto from public.calendar_links where user_id = (select auth.uid()) $$;
create or replace function public.drop_calendar(what text) returns void language sql security definer set search_path = '' as $$
  delete from public.calendar_links where user_id = (select auth.uid()) and kind = what;
  delete from public.calendar_dates where user_id = (select auth.uid()) and what = 'google';
  delete from public.busy_times where user_id = (select auth.uid()) and source = what $$;
-- the switch. False means Google has to be asked first
create function public.add_dates(yes boolean) returns boolean language sql security definer set search_path = '' as $$
  with x as (update public.calendar_links set auto = yes where user_id = (select auth.uid()) and kind = 'google' and own_calendar is not null returning 1) select exists (select 1 from x) $$;
-- server only: a new calendar to fill, or null when it is gone
create function public.dates_to(who uuid, cal text) returns void language sql security definer set search_path = '' as $$
  update public.calendar_links set own_calendar = cal, auto = cal is not null where user_id = who and kind = 'google';
  delete from public.calendar_dates where user_id = who $$;
-- server only: what to put in, and what to take out because the date or the match is off
create function public.dates_due(mid bigint default null) returns table (user_id uuid, message_id bigint, body text, off boolean, secret_locked text, own_calendar text) language sql stable security definer set search_path = '' as $$
  select l.user_id, m.id, m.body, d.user_id is not null, l.secret_locked, l.own_calendar
  from public.calendar_links l
  join public.matches x on l.user_id in (x.a, x.b)
  join public.messages m on m.match_id = x.id and m.kind = 'plan' and m.created_at > now() - interval '30 days'
  left join public.calendar_dates d on d.user_id = l.user_id and d.message_id = m.id
  cross join lateral (select m.hearted and x.mutual_at is not null and x.ended_at is null and private.is_active(x.a) and private.is_active(x.b) and not private.blocked(x.a, x.b) as yes) k
  where l.kind = 'google' and l.own_calendar is not null and (mid is null or m.id = mid) and case when d.user_id is null then l.auto and k.yes else not k.yes end
  order by m.id limit 100 $$;
create function public.date_done(who uuid, mid bigint, off boolean) returns void language sql security definer set search_path = '' as $$
  delete from public.calendar_dates where date_done.off and user_id = who and message_id = mid;
  insert into public.calendar_dates select who, mid where not date_done.off on conflict do nothing $$;
-- the same hourly job sweeps out shares and free times that ran out
create or replace function public.calendars_due() returns table (user_id uuid, kind text, secret_locked text) language sql security definer set search_path = '' as $$
  delete from public.calendar_shares where expires_at < now();
  delete from public.free_times where day < (now() at time zone 'America/Halifax')::date;
  update public.calendar_links set synced_at = now() where (user_id, kind) in (select l.user_id, l.kind from public.calendar_links l where l.kind <> 'file' and l.synced_at < now() - interval '6 hours' order by l.synced_at limit 50 for update skip locked)
  returning user_id, kind, secret_locked $$;
revoke execute on function public.my_calendars(), public.add_dates(boolean) from public, anon;
grant execute on function public.my_calendars(), public.add_dates(boolean) to authenticated;
revoke execute on function public.dates_to(uuid, text), public.dates_due(bigint), public.date_done(uuid, bigint, boolean) from public, anon, authenticated;
grant execute on function public.dates_to(uuid, text), public.dates_due(bigint), public.date_done(uuid, bigint, boolean) to service_role;

-- ---------- download my data ----------
create or replace function public.my_data() returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select jsonb_agg(to_jsonb(x)) from (select first_name, faculty, year, verified, created_at from public.profiles where id = (select auth.uid())) x),
    'details', (select jsonb_agg(to_jsonb(x)) from (select gender, wants, hoping_for, birth_date, contact, free_slots from public.private_details where user_id = (select auth.uid())) x),
    'prompts', (select jsonb_agg(to_jsonb(x)) from (select question, answer from public.prompts where user_id = (select auth.uid()) order by slot) x),
    'answers', (select jsonb_agg(to_jsonb(x)) from (select question_id, value from public.answers where user_id = (select auth.uid()) order by question_id) x),
    'messages', (select jsonb_agg(to_jsonb(x)) from (select kind, body, created_at from public.messages where sender = (select auth.uid()) order by id) x),
    'games', (select jsonb_agg(to_jsonb(x)) from (select game, round, answer from public.game_answers where user_id = (select auth.uid()) order by game, round) x),
    'busy', (select jsonb_agg(to_jsonb(x)) from (select starts_at, ends_at, label from public.busy_times where user_id = (select auth.uid()) order by starts_at) x),
    'free', (select jsonb_agg(to_jsonb(x)) from (select day, part from public.free_times where user_id = (select auth.uid()) order by day, part) x),
    'week shared', (select jsonb_agg(to_jsonb(x)) from (select level, expires_at from public.calendar_shares where owner = (select auth.uid())) x),
    'songs', (select jsonb_agg(to_jsonb(x)) from (select song from public.profile_songs where user_id = (select auth.uid()) order by slot) x),
    'saved events', (select jsonb_agg(to_jsonb(x)) from (select event_id from public.saved_events where user_id = (select auth.uid())) x),
    'feedback', (select jsonb_agg(to_jsonb(x)) from (select outcome, note, created_at from public.date_feedback where user_id = (select auth.uid())) x)) $$;
