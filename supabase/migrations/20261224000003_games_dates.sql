-- Games, songs, the shared week, date feedback and the match-day email list. Same rules: RLS everywhere, deny by default.

-- ---------- games ----------
alter table public.game_answers drop constraint game_answers_answer_check;
alter table public.game_answers add constraint game_answers_answer_check check (char_length(answer) between 1 and case when game = 'draw' then 12000 else 300 end),
  add constraint game_answers_game_check check (game in ('this', 'flags', 'guess', 'hot', 'truths', 'finish', 'draw') and round between 0 and 20),
  -- a drawing is only lines: nothing else can be hidden in it
  add constraint game_answers_draw_check check (game <> 'draw' or answer ~ '^[ML0-9 ]+$');

alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check check (char_length(body) between 1 and case when kind = 'drawing' then 12000 else 1000 end),
  add constraint messages_shape_check check (case kind
    when 'drawing' then body ~ '^[ML0-9 ]+$'
    when 'song' then body ~ '^(track|album|playlist)/[A-Za-z0-9]{22}$'
    when 'gif' then body ~ '^[a-z-]{2,20}$'
    else true end);

-- once both have drawn, both drawings land in the chat, where they can be reported like any message
create function private.swap_drawings() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.matches where id = new.match_id for update;   -- two sends at once still swap exactly once
  insert into public.messages (match_id, sender, kind, body)
    select g.match_id, g.user_id, 'drawing', g.answer from public.game_answers g
    where g.match_id = new.match_id and g.game = 'draw' and g.round = new.round
      and (select count(*) from public.game_answers x where x.match_id = new.match_id and x.game = 'draw' and x.round = new.round) = 2;
  return null;
end $$;
create trigger swap_drawings after insert on public.game_answers for each row when (new.game = 'draw') execute function private.swap_drawings();

-- how many rounds each of us has played. Counts only, never the answers
create function public.game_counts(mid uuid) returns table (game text, mine integer, theirs integer) language sql stable security definer set search_path = '' as $$
  select g.game, (count(*) filter (where g.user_id = (select auth.uid())))::integer, (count(*) filter (where g.user_id <> (select auth.uid())))::integer
  from public.game_answers g where g.match_id = mid and private.can_talk(mid) group by g.game $$;
create function public.half_done(mid uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select max(joined_at) from public.half_photos where match_id = mid and private.can_talk(mid) $$;

-- ---------- songs ----------
create table public.profile_songs (
  user_id uuid references public.profiles on delete cascade, slot smallint check (slot between 1 and 3),
  song text not null check (song ~ '^(track|album|playlist)/[A-Za-z0-9]{22}$'), primary key (user_id, slot)
);
alter table public.profile_songs enable row level security;
revoke all on public.profile_songs from anon, authenticated;
grant select, insert, update, delete on public.profile_songs to authenticated;
create policy "read mine or my match" on public.profile_songs for select to authenticated using (user_id = (select auth.uid()) or private.can_see(user_id));
create policy "write mine" on public.profile_songs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change mine" on public.profile_songs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove mine" on public.profile_songs for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- the week ----------
-- Seven days from today in Halifax. part: 0 is 9 to 5, 1 is 5 to 9, 2 is 9 to midnight
create function private.week_of(who uuid) returns table (day date, part smallint, free boolean, label text, marked boolean) language sql stable security definer set search_path = '' as $$
  select d.day, p.part::smallint,
    b.id is null and coalesce(((extract(isodow from d.day)::int - 1) * 3 + p.part)::smallint = any (pd.free_slots), false), b.label, b.id is not null
  from (select (now() at time zone 'America/Halifax')::date + n as day from generate_series(0, 6) n) d
  cross join (values (0, 9, 17), (1, 17, 21), (2, 21, 24)) as p(part, h1, h2)
  left join public.private_details pd on pd.user_id = who
  left join lateral (select t.id, t.label from public.busy_times t where t.user_id = who
    and t.starts_at < (d.day + p.h2 * interval '1 hour') at time zone 'America/Halifax' and t.ends_at > (d.day + p.h1 * interval '1 hour') at time zone 'America/Halifax'
    order by t.starts_at limit 1) b on true
  order by 1, 2 $$;
create function public.my_week() returns table (day date, part smallint, free boolean, label text, marked boolean) language sql stable security definer set search_path = '' as $$
  select * from private.week_of((select auth.uid())) $$;
-- mark one part of one day busy, or free it again. The server does the clock, so a phone in another time zone can't shift it
create function public.set_busy(d date, p smallint, busy boolean, what text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t0 timestamptz; t1 timestamptz; today date := (now() at time zone 'America/Halifax')::date; begin
  if not private.is_active(me) or p not between 0 and 2 or d not between today and today + 6 then raise exception 'not available'; end if;
  t0 := (d + (array[9, 17, 21])[p + 1] * interval '1 hour') at time zone 'America/Halifax';
  t1 := (d + (array[17, 21, 24])[p + 1] * interval '1 hour') at time zone 'America/Halifax';
  delete from public.busy_times where user_id = me and starts_at >= t0 and ends_at <= t1;
  if busy then insert into public.busy_times (user_id, starts_at, ends_at, label) values (me, t0, t1, nullif(trim(what), '')); end if;
end $$;
-- empty unless they are sharing with me right now. Labels only if they chose everything
create function public.match_week(mid uuid) returns table (day date, part smallint, free boolean, label text) language sql stable security definer set search_path = '' as $$
  select w.day, w.part, w.free, case when s.level = 'everything' then w.label end
  from public.matches m
  join public.calendar_shares s on s.owner = case when m.a = (select auth.uid()) then m.b else m.a end and s.viewer = (select auth.uid()) and s.expires_at > now()
  cross join lateral private.week_of(s.owner) w
  where m.id = mid and private.can_talk(mid) $$;

-- ---------- after the date ----------
create table public.date_feedback (
  match_id uuid references public.matches on delete cascade, user_id uuid references public.profiles on delete cascade,
  outcome text not null check (outcome in ('again', 'friends', 'no fit', 'never met')), note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(), primary key (match_id, user_id)
);
alter table public.date_feedback enable row level security;
revoke all on public.date_feedback from anon, authenticated;
grant select, insert (match_id, user_id, outcome, note) on public.date_feedback to authenticated;
create policy "mine only" on public.date_feedback for select to authenticated using (user_id = (select auth.uid()));
create policy "about my match" on public.date_feedback for insert to authenticated with check (user_id = (select auth.uid()) and private.can_talk(match_id));
create function public.admin_feedback() returns table (outcome text, note text, created_at timestamptz) language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select f.outcome, f.note, f.created_at from public.date_feedback f order by f.created_at desc limit 200;
end $$;

-- ---------- match-day email ----------
create function public.admin_match_emails() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log('match-day email', null, 'match day');
  return query select u.email::text from auth.users u join public.profiles p on p.id = u.id and p.status = 'active'
    where exists (select 1 from public.matches m where m.released_at is not null and u.id in (m.a, m.b)) order by u.email;
end $$;

revoke execute on function private.swap_drawings(), private.week_of(uuid) from public, anon, authenticated;
revoke execute on function public.game_counts(uuid), public.half_done(uuid), public.my_week(), public.set_busy(date, smallint, boolean, text), public.match_week(uuid), public.admin_feedback(), public.admin_match_emails() from public, anon;
grant execute on function public.game_counts(uuid), public.half_done(uuid), public.my_week(), public.set_busy(date, smallint, boolean, text), public.match_week(uuid), public.admin_feedback(), public.admin_match_emails() to authenticated;
