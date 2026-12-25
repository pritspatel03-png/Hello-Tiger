-- Alerts, hearts, seen, voice notes, calls, saved events and connected calendars. Same rules: RLS everywhere, deny by default.

-- ---------- messages: hearts, voice notes, GIFs ----------
alter table public.messages add column hearted boolean not null default false;   -- on a plan, a heart means "I'm in"
alter table public.messages drop constraint messages_shape_check;
alter table public.messages add constraint messages_shape_check check (case kind
  when 'drawing' then body ~ '^[ML0-9 ]+$'
  when 'song' then body ~ '^(track|album|playlist)/[A-Za-z0-9]{22}$'
  when 'gif' then body ~ '^[a-z-]{2,20}$' or body ~ '^https://static\.klipy\.com/[A-Za-z0-9/_.-]{1,300}$'
  -- a file in the sender's own folder, then its length in seconds
  when 'voice' then body ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(m4a|webm) [0-9]{1,2}$' and starts_with(body, sender::text || '/')
  else true end);
create index messages_voice on public.messages (split_part(body, ' ', 1)) where kind = 'voice';
create index messages_plans on public.messages (match_id) where kind = 'plan' and hearted;
drop trigger tell_both on public.messages;
create trigger tell_both after insert or update of hearted on public.messages for each row execute function private.tell_both();

-- ---------- alerts ----------
create table public.alerts (          -- the inbox. pushed_at is empty until the phone was told
  id bigint generated always as identity primary key, user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('match', 'mutual', 'message', 'plan', 'heart', 'game', 'call', 'events')),
  match_id uuid references public.matches on delete cascade, created_at timestamptz not null default now(), seen_at timestamptz, pushed_at timestamptz
);
create unique index alerts_once on public.alerts (user_id, kind, coalesce(match_id, '00000000-0000-0000-0000-000000000000')) where seen_at is null;
create index alerts_user on public.alerts (user_id, created_at desc); create index alerts_match on public.alerts (match_id); create index alerts_to_push on public.alerts (id) where pushed_at is null;
-- one unseen alert per kind and chat. Twenty messages in a row ring once every two minutes, not twenty times
create function private.ring(who uuid, what text, mid uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.alerts as x (user_id, kind, match_id) select who, what, mid where private.is_active(who)
  on conflict (user_id, kind, coalesce(match_id, '00000000-0000-0000-0000-000000000000')) where seen_at is null
  do update set created_at = now(), pushed_at = case when x.pushed_at > now() - interval '2 minutes' then x.pushed_at end $$;
create function private.other_in(mid uuid, me uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select case when a = me then b else a end from public.matches where id = mid and me in (a, b) $$;
create function private.ring_message() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'INSERT' then perform private.ring(private.other_in(new.match_id, new.sender), case when new.kind = 'plan' then 'plan' else 'message' end, new.match_id);
  elsif new.hearted and not old.hearted then perform private.ring(new.sender, 'heart', new.match_id); end if;
  return null; end $$;
create trigger ring_message after insert or update of hearted on public.messages for each row execute function private.ring_message();
create function private.ring_mutual() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if new.a is distinct from auth.uid() then perform private.ring(new.a, 'mutual', new.id); end if;
  if new.b is distinct from auth.uid() then perform private.ring(new.b, 'mutual', new.id); end if; return null; end $$;
create trigger ring_mutual after update of mutual_at on public.matches for each row when (old.mutual_at is null and new.mutual_at is not null) execute function private.ring_mutual();
create function private.ring_game() returns trigger language plpgsql security definer set search_path = '' as $$
declare them uuid := private.other_in(new.match_id, new.user_id); begin
  if not exists (select 1 from public.game_answers where match_id = new.match_id and game = new.game and round = new.round and user_id = them) then perform private.ring(them, 'game', new.match_id); end if;
  return null; end $$;
create trigger ring_game after insert on public.game_answers for each row execute function private.ring_game();
create function public.see_alerts() returns void language sql security definer set search_path = '' as $$
  update public.alerts set seen_at = now() where user_id = (select auth.uid()) and seen_at is null $$;
-- server only: hands each waiting alert out once. The lock screen says "New message" for all of them, never who or what
create function public.take_alerts() returns text[] language sql security definer set search_path = '' as $$
  with due as (update public.alerts set pushed_at = now() where id in (select id from public.alerts where pushed_at is null order by id limit 500 for update skip locked) returning user_id, kind, seen_at)
  select coalesce(array_agg(distinct t.token), '{}') from due join public.private_details d on d.user_id = due.user_id join public.push_tokens t on t.user_id = due.user_id
  where due.seen_at is null and private.is_active(due.user_id)
    and case due.kind when 'match' then 'match' when 'mutual' then 'mutual' when 'events' then 'events' else 'chat' end = any (d.alerts) $$;
-- Mondays, for people who asked for it, and only when something is on
create function public.queue_events() returns void language sql security definer set search_path = '' as $$
  insert into public.alerts (user_id, kind) select d.user_id, 'events' from public.private_details d
  where 'events' = any (d.alerts) and private.is_active(d.user_id) and extract(isodow from now() at time zone 'America/Halifax') = 1 and extract(hour from now() at time zone 'America/Halifax') between 10 and 20
    and exists (select 1 from public.events where approved_at is not null and starts_at between now() and now() + interval '7 days')
    and not exists (select 1 from public.alerts x where x.user_id = d.user_id and x.kind = 'events' and x.created_at > now() - interval '3 days')
  on conflict do nothing $$;
create or replace function public.admin_release(reason text) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; begin
  if not private.is_admin() then raise exception 'not available'; end if;
  update public.matches set released_at = now(), expires_at = now() + interval '48 hours' where released_at is null; get diagnostics n = row_count;
  -- already marked as pushed: the match-day alert and email go out in their own batch
  insert into public.alerts (user_id, kind, pushed_at) select distinct u, 'match', now() from (select a as u from public.matches where released_at = now() union select b from public.matches where released_at = now()) x on conflict do nothing;
  insert into public.admin_log (admin, action, reason) values (auth.uid(), 'release ' || n, reason); return n; end $$;

create function public.heart(message bigint, yes boolean) returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.messages set hearted = yes where id = message and hearted <> yes and sender <> auth.uid() and match_id = any (array(select private.my_chats())); end $$;

-- ---------- seen, and the chat list ----------
create table public.chat_reads (
  match_id uuid references public.matches on delete cascade, user_id uuid references public.profiles on delete cascade, last_id bigint not null, primary key (match_id, user_id)
);
create index chat_reads_user on public.chat_reads (user_id);
create function public.saw_chat(mid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare newest bigint; me uuid := auth.uid(); begin
  if not private.can_talk(mid) then raise exception 'not available'; end if;
  update public.alerts set seen_at = now() where user_id = me and match_id = mid and seen_at is null and kind in ('message', 'plan', 'heart', 'mutual');
  select max(id) into newest from public.messages where match_id = mid; if newest is null then return; end if;
  insert into public.chat_reads as r values (mid, me, newest) on conflict (match_id, user_id) do update set last_id = newest where r.last_id < newest;
  if found then perform realtime.send(jsonb_build_object('match_id', mid, 'last_id', newest), 'seen', 'user:' || private.other_in(mid, me), true); end if; end $$;
create function public.my_chat_list() returns table (match_id uuid, kind text, body text, mine boolean, at timestamptz, unread boolean) language sql stable security definer set search_path = '' as $$
  select c.id, l.kind, left(l.body, 200), l.sender = (select auth.uid()), l.created_at, l.sender <> (select auth.uid()) and l.id > coalesce(r.last_id, 0)
  from private.my_chats() c(id)
  join lateral (select m.id, m.kind, m.body, m.sender, m.created_at from public.messages m where m.match_id = c.id order by m.id desc limit 1) l on true
  left join public.chat_reads r on r.match_id = c.id and r.user_id = (select auth.uid()) $$;
-- typing dots: only the two people in a chat may use its channel, and nothing is saved
create policy "typing in my chat" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select realtime.topic()) = any (array(select 'chat:' || x from private.my_chats() x)));
create policy "type in my chat" on realtime.messages for insert to authenticated with check (extension = 'broadcast' and (select realtime.topic()) = any (array(select 'chat:' || x from private.my_chats() x)));

-- ---------- calls: nobody gets a surprise call ----------
create table public.calls (
  id uuid primary key default gen_random_uuid(), match_id uuid not null references public.matches on delete cascade, asker uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('voice', 'video')), state text not null default 'asked' check (state in ('asked', 'later', 'on', 'ended')),
  created_at timestamptz not null default now(), started_at timestamptz, ended_at timestamptz
);
create index calls_match on public.calls (match_id, created_at desc); create index calls_asker on public.calls (asker);
create table public.call_notes (      -- "how was that?" The other person never sees it
  call_id uuid references public.calls on delete cascade, user_id uuid references public.profiles on delete cascade,
  answer text not null check (answer in ('more', 'nice', 'no')), primary key (call_id, user_id)
);
create index call_notes_user on public.call_notes (user_id);
create function private.tell_call() returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.matches; begin
  select * into m from public.matches where id = new.match_id;
  perform realtime.send(to_jsonb(new), 'call', 'user:' || m.a, true); perform realtime.send(to_jsonb(new), 'call', 'user:' || m.b, true); return null; end $$;
create trigger tell_call after insert or update on public.calls for each row execute function private.tell_call();
create function public.ask_call(mid uuid, how text) returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid; me uuid := auth.uid(); begin
  if not private.can_talk(mid) then raise exception 'not available'; end if;
  perform 1 from public.matches where id = mid for update;
  if (select count(*) from public.calls where match_id = mid and asker = me and created_at > now() - interval '1 hour') >= 5 then raise exception 'slow down'; end if;
  update public.calls set state = 'ended', ended_at = now() where match_id = mid and state in ('asked', 'on');
  insert into public.calls (match_id, asker, kind) values (mid, me, how) returning id into c;
  perform private.ring(private.other_in(mid, me), 'call', mid); return c; end $$;
create function public.answer_call(cid uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.calls set state = case when yes then 'on' else 'later' end, started_at = case when yes then now() end
  where id = cid and state = 'asked' and asker <> auth.uid() and created_at > now() - interval '10 minutes' and match_id = any (array(select private.my_chats()));
  if not found then raise exception 'not available'; end if; end $$;
create function public.end_call(cid uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  update public.calls set state = 'ended', ended_at = now() where id = cid and state in ('asked', 'on') and match_id = any (array(select private.my_chats())); end $$;
-- our server asks this with the student's own key before it opens the room
create function public.call_open(cid uuid) returns text language sql stable security definer set search_path = '' as $$
  select kind from public.calls where id = cid and state = 'on' and started_at > now() - interval '2 hours' and match_id = any (array(select private.my_chats())) $$;

-- ---------- events ----------
alter table public.events add column about text check (char_length(about) <= 300), add column spot text check (char_length(spot) <= 80), add column rules text check (char_length(rules) <= 80),
  add column posted_by text check (char_length(posted_by) <= 60), add column free boolean not null default false;
create table public.saved_events (user_id uuid references public.profiles on delete cascade, event_id uuid references public.events on delete cascade, primary key (user_id, event_id));
create index saved_events_event on public.saved_events (event_id);
drop function public.admin_add_event(text, text, timestamptz, text, text);
create function public.admin_add_event(title text, place text, starts_at timestamptz, link text, reason text, about text default null, spot text default null, rules text default null, posted_by text default null, free boolean default false) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log('add event', null, reason);
  insert into public.events (title, place, starts_at, link, approved_at, about, spot, rules, posted_by, free) values (title, place, starts_at, nullif(link, ''), now(), nullif(about, ''), nullif(spot, ''), nullif(rules, ''), nullif(posted_by, ''), free);
end $$;

-- ---------- calendars ----------
alter table public.busy_times add column source text not null default 'me' check (source in ('me', 'google', 'outlook', 'link', 'file'));
create table public.calendar_links (  -- server only. The key to someone's calendar, locked with our server's key
  user_id uuid references public.profiles on delete cascade, kind text check (kind in ('google', 'outlook', 'link', 'file')),
  secret_locked text check (char_length(secret_locked) <= 6000), synced_at timestamptz not null default now(), primary key (user_id, kind)
);
create index calendar_links_old on public.calendar_links (synced_at);
create function public.my_calendars() returns table (kind text, synced_at timestamptz) language sql stable security definer set search_path = '' as $$
  select kind, synced_at from public.calendar_links where user_id = (select auth.uid()) $$;
create function public.drop_calendar(what text) returns void language sql security definer set search_path = '' as $$
  delete from public.calendar_links where user_id = (select auth.uid()) and kind = what;
  delete from public.busy_times where user_id = (select auth.uid()) and source = what $$;
-- swaps in the next two weeks of busy times. Only times: never a title, a place or a guest
create function public.calendar_sync(who uuid, what text, slots jsonb, locked text) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not private.is_active(who) or what not in ('google', 'outlook', 'link', 'file') then raise exception 'not available'; end if;
  insert into public.calendar_links values (who, what, locked, now()) on conflict (user_id, kind) do update set secret_locked = coalesce(excluded.secret_locked, public.calendar_links.secret_locked), synced_at = now();
  delete from public.busy_times where user_id = who and source = what;
  insert into public.busy_times (user_id, starts_at, ends_at, source) select who, s, e, what from (
    select (x ->> 0)::timestamptz as s, (x ->> 1)::timestamptz as e from jsonb_array_elements(slots) x) t
    where e > s and e > now() and s < now() + interval '15 days' order by s
    limit greatest(0, 190 - (select count(*) from public.busy_times where user_id = who)); end $$;
create function public.calendars_due() returns table (user_id uuid, kind text, secret_locked text) language sql security definer set search_path = '' as $$
  update public.calendar_links set synced_at = now() where (user_id, kind) in (select l.user_id, l.kind from public.calendar_links l where l.kind <> 'file' and l.synced_at < now() - interval '6 hours' order by l.synced_at limit 50 for update skip locked)
  returning user_id, kind, secret_locked $$;

-- ---------- files nobody uses any more: a deleted account's, or a photo that was swapped ----------
create function public.unused_files() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(bucket_id, name)), '[]') from (select o.bucket_id, o.name from storage.objects o where o.created_at < now() - interval '1 hour' and case o.bucket_id
    when 'photos' then not exists (select 1 from public.photos p where p.user_id = private.owner_of(o.name) and p.path = o.name)
    when 'blurs' then not exists (select 1 from public.photos p where p.user_id = private.owner_of(o.name) and p.blur_path = o.name)
    when 'selfies' then not exists (select 1 from public.verifications v where v.user_id = private.owner_of(o.name) and v.path = o.name)
    when 'voice' then not exists (select 1 from public.prompts p where p.user_id = private.owner_of(o.name) and p.voice_path = o.name) and not exists (select 1 from public.messages m where m.kind = 'voice' and split_part(m.body, ' ', 1) = o.name)
    else false end limit 200) x $$;
create function public.tidy_alerts() returns void language sql security definer set search_path = '' as $$ delete from public.alerts where created_at < now() - interval '30 days' $$;

-- a reported voice note has to be heard by the person reading the report
alter policy "read files" on storage.objects using (
  (bucket_id in ('photos', 'blurs', 'selfies', 'voice') and private.owner_of(name) = (select auth.uid()))
  or (bucket_id in ('blurs', 'voice') and private.owner_of(name) = any (array(select private.my_people())))
  or (bucket_id = 'photos' and private.owner_of(name) = any (array(select private.my_people())) and private.owner_of(name) = any (array(select private.my_read())))
  or (bucket_id in ('selfies', 'photos', 'voice') and (select private.is_admin())));
drop function public.admin_reports();
create function public.admin_reports() returns table (id uuid, about uuid, about_name text, reason text, details text, messages jsonb, created_at timestamptz) language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select r.id, r.about, p.first_name, r.reason, r.details,
      coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'body', m.body) order by m.id) from public.messages m where m.id = any (r.message_ids)), '[]'), r.created_at
    from public.reports r left join public.profiles p on p.id = r.about where r.closed_at is null
    order by (r.reason = 'Under 18') desc, r.created_at limit 100;
end $$;

-- ---------- lock everything, then open the minimum ----------
do $$ declare t text; begin
  foreach t in array array['alerts', 'chat_reads', 'calls', 'call_notes', 'saved_events', 'calendar_links'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;
grant select on public.alerts, public.chat_reads, public.calls to authenticated;
grant insert on public.call_notes to authenticated;
grant select, insert, delete on public.saved_events to authenticated;
revoke insert on public.busy_times from authenticated;
grant insert (user_id, starts_at, ends_at, label) on public.busy_times to authenticated;   -- never source
create policy "my alerts" on public.alerts for select to authenticated using (user_id = (select auth.uid()));
create policy "in the chat" on public.chat_reads for select to authenticated using (match_id = any (array(select private.my_chats())));
create policy "in the chat" on public.calls for select to authenticated using (match_id = any (array(select private.my_chats())));
create policy "after my call" on public.call_notes for insert to authenticated with check (user_id = (select auth.uid()) and call_id in (select id from public.calls));
create policy "only me" on public.saved_events for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke execute on function private.ring(uuid, text, uuid), private.other_in(uuid, uuid), private.ring_message(), private.ring_mutual(), private.ring_game(), private.tell_call() from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['see_alerts()', 'heart(bigint, boolean)', 'saw_chat(uuid)', 'my_chat_list()', 'ask_call(uuid, text)', 'answer_call(uuid, boolean)', 'end_call(uuid)', 'call_open(uuid)', 'my_calendars()', 'drop_calendar(text)',
    'admin_add_event(text, text, timestamptz, text, text, text, text, text, text, boolean)', 'admin_reports()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop;
  foreach f in array array['take_alerts()', 'queue_events()', 'calendar_sync(uuid, text, jsonb, text)', 'calendars_due()', 'unused_files()', 'tidy_alerts()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role'; end loop; end $$;

-- ---------- two more admin pages: where people stop, and the log ----------
create function public.admin_today() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'steps', jsonb_build_array((select count(*) from login.accounts), (select count(*) from public.private_details), (select count(distinct user_id) from public.photos),
      (select count(*) from (select 1 from public.prompts group by user_id having count(*) >= 3) x), (select count(*) from (select 1 from public.answers group by user_id having count(*) >= 20) y)),
    'form', (select jsonb_build_object('yes', count(*) filter (where want = 'yes'), 'maybe', count(*) filter (where want = 'maybe'), 'confirmed', count(confirmed_at), 'iphone', count(*) filter (where device = 'iphone'), 'android', count(*) filter (where device = 'android')) from public.interest),
    'no', (select coalesce(sum(n), 0) from public.not_interested), 'events', (select count(*) from public.events where approved_at is null),
    'oldest_report', (select min(created_at) from public.reports where closed_at is null));
end $$;
create function public.admin_history() returns table (action text, reason text, created_at timestamptz) language plpgsql security definer set search_path = '' as $$
begin perform private.require_admin(); return query select l.action, l.reason, l.at from public.admin_log l order by l.at desc limit 100; end $$;
revoke execute on function public.admin_today(), public.admin_history() from public, anon; grant execute on function public.admin_today(), public.admin_history() to authenticated;
