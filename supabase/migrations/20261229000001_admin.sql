-- Everything the 29 admin screens need. Same rules as before: every function checks the admins table AND two-step login itself.
-- Admins see people as numbers. A name, a face or an email only shows once someone is opened, and opening is logged.

-- ---------- numbers ----------
alter table login.accounts add column number integer generated always as identity, add column pass_changed_at timestamptz;
create unique index accounts_number on login.accounts (number);
alter table public.admins add column number smallint generated always as identity;

-- ---------- the log: add only ----------
alter table public.admin_log add check (char_length(reason) <= 500), add check (char_length(action) <= 80);
create index admin_log_target on public.admin_log (target, id desc);
create function private.log_is_final() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'The log can only be added to'; end $$;
create trigger final before update or delete on public.admin_log for each row execute function private.log_is_final();
create trigger final_all before truncate on public.admin_log for each statement execute function private.log_is_final();

create function private.halifax() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Halifax')::date $$;
-- admins take turns, one day each, in the order they were added
create function private.on_call(d date) returns uuid language sql stable security definer set search_path = '' as $$
  select user_id from (select user_id, row_number() over (order by number) - 1 as r, count(*) over () as n from public.admins) x where r = (d - date '2026-01-01') % n $$;

-- who is at the door? A student who tries is written down, once a day at most
create function public.knock_admin() returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); begin
  if me is null then raise exception 'not available'; end if;
  if not exists (select 1 from public.admins where user_id = me) then
    if not exists (select 1 from public.admin_log where target = me and action = 'refused' and at > now() - interval '1 day') then
      insert into public.admin_log (admin, action, target, reason) values (me, 'refused', me, 'Not an admin'); end if;
    return 'no';
  end if;
  return case when exists (select 1 from login.two_step where account = me and confirmed_at is not null) then 'code' else 'setup' end;
end $$;

-- ---------- login ----------
-- After a wrong password. The fifth one starts the 15 minutes, and if it was an admin's, returns every admin's email so they can be told.
create function public.login_wrong(p_email text) returns text[] language plpgsql security definer set search_path = '' as $$
declare who uuid; begin
  update login.accounts set paused_until = now() + interval '15 minutes' where email = p_email and wrong_tries >= 5 and paused_until is null returning id into who;
  if who is null or not exists (select 1 from public.admins where user_id = who) then return '{}'; end if;
  insert into public.admin_log (admin, action, target, reason) values (who, 'locked', who, 'Five wrong passwords');
  return array(select a.email from login.accounts a join public.admins x on x.user_id = a.id order by x.number);
end $$;
-- An admin who was away loses the two-step part. The page logs out after 15 quiet minutes; this is the lock behind it, for a page that didn't.
create or replace function public.login_refresh(p_old text, p_new text) returns table (account uuid, session uuid, two_step boolean) language plpgsql security definer set search_path = '' as $$
declare r login.refresh; s login.sessions; begin
  select x.* into s from login.sessions x join login.refresh y on y.session = x.id where y.token_hash = p_old for update of x;
  if s.id is null or s.ended_at is not null or s.expires_at < now() then return; end if;
  select * into r from login.refresh x where x.token_hash = p_old;
  if r.used_at < now() - interval '30 seconds' then update login.sessions x set ended_at = now() where x.id = s.id; return; end if;
  if s.last_used_at < now() - interval '30 minutes' then s.two_step_until := null; end if;
  update login.refresh x set used_at = coalesce(x.used_at, now()) where x.token_hash = p_old;
  insert into login.refresh (token_hash, session) values (p_new, s.id);
  update login.sessions x set last_used_at = now(), expires_at = now() + interval '60 days', two_step_until = s.two_step_until where x.id = s.id;
  return query select s.account, s.id, coalesce(s.two_step_until > now(), false); end $$;
create or replace function public.login_new_password(p_ticket text, p_pass text) returns uuid language plpgsql security definer set search_path = '' as $$
declare who uuid; begin
  update login.codes c set used_at = now() from login.accounts a where c.purpose = 'ticket' and c.code_hash = p_ticket and c.used_at is null and c.expires_at > now() and a.email = c.email returning a.id into who;
  if who is null then return null; end if;
  update login.accounts set pass_hash = p_pass, pass_changed_at = now(), wrong_tries = 0, paused_until = null where id = who;
  perform public.login_end(who); return who; end $$;
create or replace function public.login_two_step_pass(p_account uuid, p_session uuid, p_step bigint) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  update login.two_step set last_step = p_step, confirmed_at = coalesce(confirmed_at, now()) where account = p_account and last_step < p_step; if not found then return false; end if;
  update login.sessions set two_step_until = now() + interval '8 hours' where id = p_session and account = p_account and ended_at is null; if not found then return false; end if;
  insert into public.admin_log (admin, action, target, reason) select p_account, 'logged in', p_account, device from login.sessions where id = p_session; return true; end $$;

create function public.admin_me() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('email', a.email, 'password_at', coalesce(a.pass_changed_at, a.created_at), 'two_step_at', t.confirmed_at,
      'team', (select jsonb_agg(jsonb_build_object('id', x.user_id, 'number', x.number, 'me', x.user_id = a.id, 'today', x.user_id = private.on_call(private.halifax()), 'tomorrow', x.user_id = private.on_call(private.halifax() + 1),
        'phone', exists (select 1 from login.two_step s where s.account = x.user_id and s.confirmed_at is not null)) order by x.number) from public.admins x))
    from login.accounts a left join login.two_step t on t.account = a.id where a.id = auth.uid());
end $$;
-- the old phone stops working right away. Someone else's is also logged out everywhere
create function public.admin_new_phone(who uuid, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.admins where user_id = who) then raise exception 'not available'; end if;
  perform private.log('new phone', who, reason);
  delete from login.two_step where account = who;
  if who <> auth.uid() then perform public.login_end(who); end if;
end $$;

-- ---------- photos: nobody sees one until a person says yes ----------
alter table public.photos add column created_at timestamptz not null default now(), add column okayed_at timestamptz;
create index photos_waiting on public.photos (created_at) where okayed_at is null;
revoke insert, update on public.photos from authenticated;
grant insert (user_id, slot, path, blur_path), update (user_id, slot, path, blur_path) on public.photos to authenticated;   -- never okayed_at
create function private.photo_again() returns trigger language plpgsql set search_path = '' as $$ begin new.okayed_at := null; new.created_at := now(); return new; end $$;
create trigger photo_again before update on public.photos for each row when (old.path <> new.path or old.blur_path <> new.blur_path or old.slot <> new.slot or old.user_id <> new.user_id) execute function private.photo_again();
-- the files of my matches that were okayed. A file put back under the same name after the okay is newer than it, so it stays hidden
create function private.my_files() returns setof text language sql stable security definer set search_path = '' as $$
  select f.bucket || '/' || f.name from public.photos p
  cross join lateral (values ('photos', p.path), ('photos', regexp_replace(p.path, '-l\.jpg$', '-s.jpg')), ('blurs', p.blur_path)) f(bucket, name)
  where p.user_id = any (array(select private.my_people())) and p.okayed_at is not null
    and not exists (select 1 from storage.objects o where o.bucket_id = f.bucket and o.name = f.name and o.created_at > p.okayed_at) $$;
-- voice notes someone attached to a report. An admin can't open any other voice note
create function private.reported_voice() returns setof text language sql stable security definer set search_path = '' as $$
  select split_part(m.body, ' ', 1) from public.reports r cross join lateral unnest(r.message_ids) i join public.messages m on m.id = i where m.kind = 'voice' and private.is_admin() $$;
alter policy "read mine or my match" on public.photos using (user_id = (select auth.uid()) or (okayed_at is not null and user_id = any (array(select private.my_people()))));
alter policy "read files" on storage.objects using (
  (bucket_id in ('photos', 'blurs', 'selfies', 'voice') and private.owner_of(name) = (select auth.uid()))
  or (bucket_id = 'voice' and private.owner_of(name) = any (array(select private.my_people())))
  or (bucket_id = 'blurs' and bucket_id || '/' || name = any (array(select private.my_files())))
  or (bucket_id = 'photos' and bucket_id || '/' || name = any (array(select private.my_files())) and private.owner_of(name) = any (array(select private.my_read())))
  or (bucket_id in ('selfies', 'photos', 'blurs') and (select private.is_admin()))
  or (bucket_id = 'voice' and (select private.is_admin()) and name = any (array(select private.reported_voice()))));

create function public.admin_photos() returns table (user_id uuid, number integer, slot smallint, path text, blur_path text, created_at timestamptz, reports bigint, seen timestamptz) language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select p.user_id, a.number, p.slot, p.path, p.blur_path, p.created_at, (select count(*) from public.reports r where r.about = p.user_id), now()
    from public.photos p join login.accounts a on a.id = p.user_id where p.okayed_at is null order by p.created_at limit 12;
end $$;
-- seen: when the admin's page loaded it. The okay counts from then, so a file swapped in while they were looking isn't okayed too
create function public.admin_photo(who uuid, n smallint, file text, ok boolean, seen timestamptz, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if ok then update public.photos set okayed_at = least(seen, now()) where user_id = who and slot = n and path = file and okayed_at is null and created_at <= seen;
  else delete from public.photos where user_id = who and slot = n and path = file; end if;
  if not found then raise exception 'They changed that photo. Look again.'; end if;
  perform private.log(case when ok then 'okay photo' else 'remove photo' end, who, reason);
end $$;

-- ---------- reports, and what an admin can do about someone ----------
alter table public.reports add column outcome text check (outcome in ('nothing', 'warned', 'suspended', 'banned'));
create index reports_done on public.reports (closed_at desc) where closed_at is not null;
alter table public.profiles add column suspended_until timestamptz;
create index profiles_suspended on public.profiles (suspended_until) where status = 'suspended';

create function private.punish(who uuid, action text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.admins where user_id = who) then raise exception 'That is an admin. Take them off the team in the database first.'; end if;
  if action = 'suspended' then update public.profiles set status = 'suspended', suspended_until = now() + interval '7 days' where id = who and status <> 'banned';
  elsif action = 'banned' then
    update public.profiles set status = 'banned', suspended_until = null where id = who;
    insert into private.banned select private.email_hash(a.email) from login.accounts a where a.id = who on conflict do nothing;
  elsif action = 'active' then
    update public.profiles set status = 'active', suspended_until = null where id = who and status in ('suspended', 'banned');
    delete from private.banned where hash = (select private.email_hash(a.email) from login.accounts a where a.id = who);
  end if;
  if action in ('suspended', 'banned') then
    delete from public.push_tokens where user_id = who;
    delete from public.calendar_shares where owner = who or viewer = who;
  end if;
end $$;
drop function public.admin_close_report(uuid, text, text);
create function public.admin_close_report(rid uuid, action text, reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare who uuid; begin
  perform private.require_admin();
  if action is null or action not in ('nothing', 'warned', 'suspended', 'banned') then raise exception 'not available'; end if;
  update public.reports r set closed_at = now(), outcome = action where r.id = rid and r.closed_at is null returning r.about into who;
  if not found then raise exception 'Someone already closed that one.'; end if;
  perform private.log('report: ' || action, who, reason);
  if who is not null and action <> 'nothing' then perform private.punish(who, action); end if;
  return who;   -- our server emails them
end $$;
drop function public.admin_reports();
create function public.admin_reports(closed boolean default false) returns table (id uuid, about uuid, number integer, reason text, details text, messages jsonb, created_at timestamptz, closed_at timestamptz, outcome text, before bigint, last_outcome text)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select r.id, r.about, a.number, r.reason, r.details,
      coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'body', m.body) order by m.id) from public.messages m where m.id = any (r.message_ids)), '[]'), r.created_at, r.closed_at, r.outcome,
      (select count(*) from public.reports o where o.about = r.about and o.id <> r.id and o.created_at <= r.created_at),
      (select o.outcome from public.reports o where o.about = r.about and o.id <> r.id and o.outcome is not null order by o.closed_at desc limit 1)
    from public.reports r left join login.accounts a on a.id = r.about where (r.closed_at is not null) = closed
    order by case when closed then null else r.reason in ('Under 18', 'Something happened in person') end desc nulls last, case when closed then r.closed_at end desc nulls last, r.created_at limit 100;
end $$;
-- a new report rings the phone of whoever is on call. The lock screen says "New message", like every other alert
alter table public.alerts drop constraint alerts_kind_check, add constraint alerts_kind_check check (kind in ('match', 'mutual', 'message', 'plan', 'heart', 'game', 'call', 'events', 'report'));
create function private.ring_report() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform private.ring(private.on_call(private.halifax()), 'report', null); return null; end $$;
create trigger ring_report after insert on public.reports for each row execute function private.ring_report();
create or replace function public.take_alerts() returns text[] language sql security definer set search_path = '' as $$
  with due as (update public.alerts set pushed_at = now() where id in (select id from public.alerts where pushed_at is null order by id limit 500 for update skip locked) returning user_id, kind, seen_at)
  select coalesce(array_agg(distinct t.token), '{}') from due join public.private_details d on d.user_id = due.user_id join public.push_tokens t on t.user_id = due.user_id
  where due.seen_at is null and private.is_active(due.user_id)
    and (due.kind = 'report' or case due.kind when 'match' then 'match' when 'mutual' then 'mutual' when 'events' then 'events' else 'chat' end = any (d.alerts)) $$;

-- ---------- people ----------
create function public.admin_people(q text default '', show text default 'all', before integer default null) returns table (number integer, faculty text, joined timestamptz, reports bigint, status text) language plpgsql security definer set search_path = '' as $$
declare w text := lower(trim(coalesce(q, ''))); n integer; begin
  perform private.require_admin();
  if w ~ '^(user\s*)?[0-9]{1,8}$' then n := regexp_replace(w, '\D', '', 'g')::integer; end if;
  if w ~ '^[a-z]{2}[0-9]{6}$' then w := w || '@dal.ca'; end if;   -- only a whole email finds someone, so nobody can browse them
  return query select a.number, p.faculty, a.created_at, (select count(*) from public.reports r where r.about = a.id), coalesce(p.status::text, 'new')
    from login.accounts a left join public.profiles p on p.id = a.id
    where (before is null or a.number < before) and (w = '' or a.number = n or a.email = w)
      and case show when 'reported' then exists (select 1 from public.reports r where r.about = a.id) when 'paused' then p.status in ('paused', 'suspended') when 'removed' then p.status = 'banned' else true end
    order by a.number desc limit 50;
end $$;
create function public.admin_person(n integer, reason text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a login.accounts; begin
  perform private.require_admin();
  select * into a from login.accounts x where x.number = n; if a.id is null then raise exception 'Nobody has that number.'; end if;
  perform private.log('opened', a.id, reason);
  return jsonb_build_object('id', a.id, 'number', a.number, 'joined', a.created_at,
    'admin', exists (select 1 from public.admins where user_id = a.id),
    'last_here', (select max(last_used_at) from login.sessions where account = a.id),
    'profile', (select jsonb_build_object('first_name', p.first_name, 'faculty', p.faculty, 'status', p.status, 'suspended_until', p.suspended_until, 'verified', p.verified) from public.profiles p where p.id = a.id),
    'adult', (select adult_confirmed_at is not null from public.private_details where user_id = a.id),
    'selfie', (select jsonb_build_object('status', v.status, 'at', v.created_at) from public.verifications v where v.user_id = a.id),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('slot', f.slot, 'path', f.path, 'okayed', f.okayed_at is not null) order by f.slot) from public.photos f where f.user_id = a.id), '[]'),
    'before', coalesce((select jsonb_agg(to_jsonb(h) order by h.at desc) from (
        select r.created_at as at, 'report' as kind, r.reason as what, coalesce(r.outcome, 'waiting') as ended from public.reports r where r.about = a.id
        union all select l.at, 'log', l.action, '' from public.admin_log l where l.target = a.id and l.action not like 'report:%' and l.action not in ('opened', 'logged in', 'refused', 'locked')
        order by 1 desc limit 30) h), '[]'));
end $$;
create function public.admin_act(who uuid, action text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if action is null or action not in ('warned', 'suspended', 'banned', 'active', 'selfie', 'logout') or not exists (select 1 from login.accounts where id = who) then raise exception 'not available'; end if;
  perform private.log(action, who, reason);
  if action = 'logout' then perform public.login_end(who);
  elsif action = 'selfie' then
    update public.profiles set verified = false where id = who;
    update public.verifications set status = 'rejected', note = admin_act.reason where user_id = who;
  else perform private.punish(who, action); end if;
end $$;

-- ---------- the 20 questions ----------
create table public.quiz (            -- the app reads these. A question keeps its number for ever: the matcher knows them by it
  id smallint primary key check (id between 1 and 20), question text not null check (char_length(question) between 3 and 120),
  options text[] not null check (cardinality(options) = 4 and array_position(options, '') is null and char_length(array_to_string(options, '')) <= 240),
  weight smallint not null check (weight between 1 and 3), edited boolean not null default false   -- edited: the matcher stops giving the old question's reasons
);
insert into public.quiz (id, question, options, weight) values
  (1, 'Crossing the Quad in February?', array['Embrace the snow', 'Tunnels, always', 'Run for it', 'Not leaving my bed'], 1),
  (2, 'Your spot in the Killam?', array['Silent floor, headphones on', 'The atrium, with a coffee', 'Napping in the stacks', 'I have never been'], 1),
  (3, 'Best way to say sorry?', array['Just say it', 'Food', 'A long text', 'I’m never wrong'], 2),
  (4, 'Friday night?', array['Out until late', 'A few friends, one couch', 'Asleep by eleven', 'Depends who’s asking'], 2),
  (5, 'How fast do you text back?', array['Right away', 'Within the hour', 'By tonight', 'I’m bad at it'], 2),
  (6, 'Plans for the weekend?', array['Booked a week ago', 'A rough idea', 'Decide that morning', 'What plans?'], 2),
  (7, 'A good first date?', array['Coffee and talking', 'A walk on the waterfront', 'Doing something silly', 'Food, lots of it'], 1),
  (8, 'Saturday morning?', array['Up early', 'Up by ten', 'Noon-ish', 'What morning?'], 1),
  (9, 'Drinking?', array['Never', 'Sometimes', 'Most weekends', 'Often'], 3),
  (10, 'Smoking or vaping?', array['Never', 'Rarely', 'Socially', 'Daily'], 3),
  (11, 'When you disagree?', array['Talk it out now', 'Cool off first', 'Make a joke', 'Let it go'], 3),
  (12, 'Time alone?', array['I need lots', 'Some every day', 'A little is fine', 'I’d rather have company'], 2),
  (13, 'Holding hands in public?', array['Always', 'Sometimes', 'Rarely', 'Please no'], 2),
  (14, 'Grades?', array['Everything', 'Pretty important', 'Pass and live', 'What grades?'], 2),
  (15, 'How do you show you care?', array['Time together', 'Kind words', 'Doing things', 'Small gifts'], 2),
  (16, 'What makes you laugh?', array['Dry one-liners', 'Total nonsense', 'Teasing', 'Memes'], 2),
  (17, 'Pets?', array['Dogs', 'Cats', 'Both', 'No thanks'], 1),
  (18, 'Exercise?', array['Most days', 'A few times a week', 'Walking to class', 'Absolutely not'], 1),
  (19, 'After graduation?', array['Stay in Halifax', 'Go back home', 'Somewhere big', 'No idea yet'], 1),
  (20, 'What matters most?', array['Honesty', 'Kindness', 'Humour', 'Drive'], 3);
create policy "anyone logged in" on public.quiz for select to authenticated using (true);
create function public.admin_quiz() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'options', q.options, 'weight', q.weight, 'answered', coalesce(a.n, 0)) order by q.id)
    from public.quiz q left join (select question_id, count(*) as n from public.answers group by question_id) a on a.question_id = q.id);
end $$;
-- new words mean a new question, so the old answers to it go and people are asked again. A new weight changes nothing for them
create function public.admin_quiz_save(n smallint, p_question text, p_options text[], p_weight smallint, reason text) returns integer language plpgsql security definer set search_path = '' as $$
declare gone integer := 0; o text[] := array(select trim(x) from unnest(p_options) with ordinality u(x, i) order by i); new_words boolean; begin
  perform private.require_admin();
  select question <> trim(p_question) or options <> o into new_words from public.quiz where id = n for update; if new_words is null then raise exception 'not available'; end if;
  if exists (select 1 from public.matches where released_at is not null) then raise exception 'Matches are already out.'; end if;
  if new_words and not private.crushes_open() then raise exception 'The quiz is closed, so nobody could answer it again.'; end if;
  update public.quiz set question = trim(p_question), options = o, weight = p_weight, edited = edited or new_words where id = n;
  if new_words then delete from public.answers where question_id = n; get diagnostics gone = row_count; end if;
  perform private.log('quiz question ' || n, null, reason); return gone;
end $$;
-- the quiz really closes: until now only the app's own words said so
grant execute on function private.crushes_open() to authenticated;
drop policy "only me" on public.answers;
create policy "read mine" on public.answers for select to authenticated using (user_id = (select auth.uid()));
create policy "answer until it closes" on public.answers for insert to authenticated with check (user_id = (select auth.uid()) and (select private.crushes_open()));
create policy "change until it closes" on public.answers for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.crushes_open()));
create policy "clear until it closes" on public.answers for delete to authenticated using (user_id = (select auth.uid()) and (select private.crushes_open()));

-- ---------- data requests ----------
create table public.data_requests (   -- server only. After an account is gone only its number is left
  id uuid primary key default gen_random_uuid(), account uuid references login.accounts on delete set null, number integer not null,
  kind text not null check (kind in ('copy', 'fix', 'delete')), note text check (char_length(note) <= 500), file text check (char_length(file) <= 120),
  created_at timestamptz not null default now(), closed_at timestamptz, outcome text check (char_length(outcome) <= 500)
);
create unique index data_requests_once on public.data_requests (account, kind) where closed_at is null;
create index data_requests_account on public.data_requests (account);
create index data_requests_open on public.data_requests (created_at) where closed_at is null; create index data_requests_done on public.data_requests (closed_at desc) where closed_at is not null;
create function public.ask_data(what text, about text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or what is null or what not in ('copy', 'fix') or (what = 'fix' and coalesce(trim(about), '') = '') then raise exception 'not available'; end if;
  insert into public.data_requests (account, number, kind, note) select a.id, a.number, what, nullif(trim(about), '') from login.accounts a where a.id = auth.uid()
  on conflict (account, kind) where closed_at is null do nothing;   -- asking twice is still one question
end $$;
create function public.admin_requests() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'open', coalesce((select jsonb_agg(to_jsonb(x)) from (select id, number, kind, note, file is not null as ready, created_at from public.data_requests where closed_at is null order by created_at limit 50) x), '[]'),
    'done', coalesce((select jsonb_agg(to_jsonb(x)) from (select id, number, kind, outcome, closed_at from public.data_requests where closed_at is not null order by closed_at desc limit 50) x), '[]'));
end $$;
-- step: 'file' and 'send' only check and log, our server does the rest. 'fixed' and 'no' close it
create function public.admin_request(rid uuid, step text, reason text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.data_requests; begin
  perform private.require_admin();
  select * into r from public.data_requests where id = rid and closed_at is null for update;
  if r.id is null or r.account is null or step is null or step not in ('file', 'send', 'fixed', 'no') or (step in ('file', 'send') and r.kind <> 'copy') or (step = 'fixed' and r.kind <> 'fix') then raise exception 'not available'; end if;
  if step = 'send' and r.file is null then raise exception 'Make the file first.'; end if;
  perform private.log('data: ' || step, r.account, reason);
  if step in ('fixed', 'no') then update public.data_requests set closed_at = now(), outcome = case when step = 'no' then 'Said no: ' else '' end || reason where id = rid; end if;
  return jsonb_build_object('account', r.account, 'file', r.file);
end $$;
-- server only. Never sent to an admin's browser, because their own chat messages are in it. Nobody else's words or names are
set check_function_bodies = off;   -- free_times comes two files later
create function public.data_copy(p_account uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'account', (select jsonb_build_object('email', a.email, 'joined', a.created_at) from login.accounts a where a.id = p_account),
    'profile', (select to_jsonb(x) from (select first_name, faculty, year, verified, created_at from public.profiles where id = p_account) x),
    'details', (select to_jsonb(x) from (select gender, wants, hoping_for, birth_date, contact, free_slots from public.private_details where user_id = p_account) x),
    'prompts', coalesce((select jsonb_agg(to_jsonb(x)) from (select question, answer from public.prompts where user_id = p_account order by slot) x), '[]'),
    'answers', coalesce((select jsonb_agg(to_jsonb(x)) from (select n.question_id, z.question, z.options[n.value + 1] as answer from public.answers n left join public.quiz z on z.id = n.question_id where n.user_id = p_account order by n.question_id) x), '[]'),
    'matches', coalesce((select jsonb_agg(to_jsonb(x)) from (select reasons, released_at, mutual_at, ended_at from public.matches where p_account in (a, b) and released_at <= now()) x), '[]'),
    'messages', coalesce((select jsonb_agg(to_jsonb(x)) from (select kind, body, created_at from public.messages where sender = p_account order by id) x), '[]'),
    'games', coalesce((select jsonb_agg(to_jsonb(x)) from (select game, round, answer from public.game_answers where user_id = p_account order by game, round) x), '[]'),
    'busy', coalesce((select jsonb_agg(to_jsonb(x)) from (select starts_at, ends_at, label from public.busy_times where user_id = p_account order by starts_at) x), '[]'),
    'marked_free', coalesce((select jsonb_agg(to_jsonb(x)) from (select day, part from public.free_times where user_id = p_account order by day, part) x), '[]'),
    'songs', coalesce((select jsonb_agg(song order by slot) from public.profile_songs where user_id = p_account), '[]'),
    'feedback', coalesce((select jsonb_agg(to_jsonb(x)) from (select outcome, note, created_at from public.date_feedback where user_id = p_account) x), '[]')) $$;
set check_function_bodies = on;
create or replace function public.login_delete(p_account uuid) returns void language sql security definer set search_path = '' as $$
  update public.data_requests set closed_at = now(), outcome = 'They deleted their account' where account = p_account and closed_at is null;
  insert into public.data_requests (number, kind, closed_at, outcome) select number, 'delete', now(), 'They did it in the app' from login.accounts where id = p_account;
  delete from login.codes where email = (select email from login.accounts where id = p_account); delete from login.accounts where id = p_account $$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('exports', 'exports', false, 5000000, array['application/json']);   -- no policy: only our server reaches it

-- ---------- emails ----------
create table public.email_counts (kind text primary key check (char_length(kind) <= 20), sent integer not null default 0, failed integer not null default 0);   -- only how many, never who
create function public.count_email(p_kind text, p_ok boolean) returns void language sql security definer set search_path = '' as $$
  insert into public.email_counts as c values (p_kind, p_ok::int, (not p_ok)::int) on conflict (kind) do update set sent = c.sent + excluded.sent, failed = c.failed + excluded.failed $$;
create table public.launch (id boolean primary key default true check (id), subject text not null check (char_length(subject) between 1 and 120), message text not null check (char_length(message) between 1 and 2000), tested_at timestamptz, started_at timestamptz);
alter table public.interest add column launched_at timestamptz;
create index interest_new on public.interest (created_at desc); create index interest_to_tell on public.interest (created_at) where confirmed_at is not null and launched_at is null;
create function public.admin_emails() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('counts', coalesce((select jsonb_object_agg(kind, jsonb_build_array(sent, failed)) from public.email_counts), '{}'),
    'launch', (select to_jsonb(l) - 'id' from public.launch l), 'confirmed', (select count(*) from public.interest where confirmed_at is not null), 'left', (select count(*) from public.interest where confirmed_at is not null and launched_at is null));
end $$;
-- a test first, then the same words to everyone. Returns the admin's own email for the test
create function public.admin_launch(step text, p_subject text, p_message text, reason text) returns text language plpgsql security definer set search_path = '' as $$
declare s text := trim(p_subject); m text := trim(p_message); begin
  perform private.require_admin();
  if step = 'test' then
    if exists (select 1 from public.launch where started_at is not null) then raise exception 'It already went out.'; end if;
    insert into public.launch (subject, message, tested_at) values (s, m, now()) on conflict (id) do update set subject = excluded.subject, message = excluded.message, tested_at = now();
  elsif step = 'send' then
    update public.launch set started_at = coalesce(started_at, now()) where subject = s and message = m and tested_at is not null;
    if not found then raise exception 'Send yourself a test of these exact words first.'; end if;
  else raise exception 'not available'; end if;
  perform private.log('launch email: ' || step, null, reason);
  return (select email from login.accounts where id = auth.uid());
end $$;
-- server only: hands out the next few addresses once each. What couldn't be sent goes back
create function public.launch_next(p_max integer) returns table (email text, first_name text) language sql security definer set search_path = '' as $$
  update public.interest i set launched_at = now() where i.email in (select x.email from public.interest x where x.confirmed_at is not null and x.launched_at is null and exists (select 1 from public.launch where started_at is not null) order by x.created_at limit least(p_max, 50) for update skip locked) returning i.email, i.first_name $$;
create function public.launch_back(p_emails text[]) returns void language sql security definer set search_path = '' as $$ update public.interest set launched_at = null where email = any (p_emails) $$;
create function public.leave_interest(p_email text) returns void language sql security definer set search_path = '' as $$ delete from public.interest where email = p_email $$;
create function public.admin_interest(before timestamptz default null) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('form', count(*), 'confirmed', count(confirmed_at), 'waiting', count(*) - count(confirmed_at), 'iphone', count(*) filter (where device = 'iphone'), 'android', count(*) filter (where device = 'android'), 'other', count(*) filter (where device = 'other'),
      'maybe', count(*) filter (where want = 'maybe'), 'no', (select coalesce(sum(n), 0) from public.not_interested),
      'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (select i.first_name, left(i.email, 1) || '••••' || substr(i.email, 8, 1) || '@dal.ca' as email, i.device, i.confirmed_at is not null as confirmed, i.created_at
        from public.interest i where before is null or i.created_at < before order by i.created_at desc limit 50) x), '[]')) from public.interest);
end $$;

-- ---------- match run ----------
create function public.admin_doors(open boolean, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare feb10 constant timestamptz := '2027-02-10T23:59:59-04:00'; begin
  perform private.require_admin();
  if open is null or exists (select 1 from public.matches where released_at is not null) then raise exception 'Matches are already out.'; end if;
  if open and now() > feb10 then raise exception 'February 10 is over.'; end if;
  perform private.log(case when open then 'opened the quiz' else 'closed the quiz' end, null, reason);
  update public.app_config set signups_close = case when open then feb10 else least(signups_close, now()) end where id;
end $$;
create function public.admin_start_over(reason text) returns integer language plpgsql security definer set search_path = '' set statement_timeout = '30s' as $$
declare n integer; begin
  perform private.require_admin();
  delete from public.matches where released_at is null; get diagnostics n = row_count;
  perform private.log('threw away ' || n || ' matches', null, reason); return n;
end $$;
create or replace function public.admin_match_input() returns jsonb language plpgsql security definer set search_path = '' set statement_timeout = '30s' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'students', coalesce((select json_agg(json_build_object('id', p.id, 'number', l.number, 'year', p.year, 'gender', d.gender, 'wants', d.wants, 'hopingFor', d.hoping_for, 'free', d.free_slots, 'answers', coalesce(a.answers, '{}')))::jsonb
      from public.profiles p join public.private_details d on d.user_id = p.id join login.accounts l on l.id = p.id
      left join (select user_id, json_object_agg(question_id, json_build_array(value, weight)) as answers from public.answers group by user_id) a on a.user_id = p.id
      where p.verified and p.status = 'active'), '[]'),
    'quiz', (select jsonb_agg(jsonb_build_object('id', id, 'weight', weight, 'edited', edited)) from public.quiz),
    'blocked', coalesce((with here as materialized (select id, private.email_hash(email) as hash from login.accounts where exists (select 1 from public.early_blocks))
      select jsonb_agg(jsonb_build_array(x.a, x.b)) from (select blocker as a, blocked as b from public.blocks union select e.blocker, h.id from public.early_blocks e join here h on h.hash = e.target_hash) x), '[]'),
    'crushes', private.mutual_crushes());
end $$;

-- ---------- events ----------
create function public.admin_edit_event(eid uuid, change jsonb, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.events set title = change ->> 'title', place = change ->> 'place', starts_at = (change ->> 'starts_at')::timestamptz, link = nullif(change ->> 'link', ''), about = nullif(change ->> 'about', ''),
    spot = nullif(change ->> 'spot', ''), rules = nullif(change ->> 'rules', ''), posted_by = nullif(change ->> 'posted_by', ''), free = coalesce((change ->> 'free')::boolean, false) where id = eid;
  if not found then raise exception 'That event is gone.'; end if;
  perform private.log('edit event', eid, reason);
end $$;

-- ---------- today, the numbers in the menu, and the log ----------
create or replace function public.admin_stats() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'verified', (select count(*) from public.profiles where verified and status = 'active'),
    'reports', (select count(*) from public.reports where closed_at is null), 'photos', (select count(*) from public.photos where okayed_at is null),
    'selfies', (select count(*) from public.verifications where status = 'pending'), 'events', (select count(*) from public.events where approved_at is null and starts_at > now()),
    'requests', (select count(*) from public.data_requests where closed_at is null),
    'waiting', (select count(*) from public.matches where released_at is null), 'released', (select count(*) from public.matches where released_at is not null),
    'closed', (select signups_close <= now() from public.app_config), 'closed_message', (select closed_message from public.app_config),
    'oldest_report', (select min(created_at) from public.reports where closed_at is null));
end $$;
create or replace function public.admin_today() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'steps', jsonb_build_array((select count(*) from login.accounts), (select count(*) from public.private_details), (select count(distinct user_id) from public.photos),
      (select count(*) from (select 1 from public.prompts group by user_id having count(*) >= 3) x), (select count(*) from (select 1 from public.answers group by user_id having count(*) >= 20) y)),
    'oldest_photo', (select min(created_at) from public.photos where okayed_at is null), 'next_event', (select min(starts_at) from public.events where approved_at is null and starts_at > now()),
    'oldest_request', (select min(created_at) from public.data_requests where closed_at is null));
end $$;
drop function public.admin_history();
create function public.admin_history(show text default 'all', before bigint default null) returns table (id bigint, at timestamptz, who text, action text, about integer, reason text) language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select l.id, l.at, case when x.number is not null then 'Admin ' || x.number when w.number is not null then 'User ' || lpad(w.number::text, 4, '0') else 'Gone' end, l.action, case when l.target is distinct from l.admin then a.number end, l.reason
    from public.admin_log l left join public.admins x on x.user_id = l.admin left join login.accounts w on w.id = l.admin left join login.accounts a on a.id = l.target
    where (before is null or l.id < before) and case show
      when 'photos' then l.action in ('okay photo', 'remove photo', 'verify', 'reject selfie') when 'logins' then l.action in ('logged in', 'locked', 'refused', 'new phone')
      when 'people' then l.action not in ('okay photo', 'remove photo', 'verify', 'reject selfie', 'logged in', 'locked', 'refused', 'new phone') else true end
    order by l.id desc limit 50;
end $$;

-- ---------- the hourly clean-up ----------
create or replace function public.login_tidy() returns void language sql security definer set search_path = '' as $$
  delete from login.codes where created_at < now() - interval '2 days';
  delete from public.interest where confirmed_at is null and created_at < now() - interval '7 days';
  delete from login.refresh where used_at < now() - interval '7 days' and created_at < now() - interval '7 days';
  delete from login.sessions where ended_at < now() - interval '30 days' or expires_at < now();
  update public.profiles set status = 'active', suspended_until = null where status = 'suspended' and suspended_until < now();
  delete from login.hits where bucket < floor(extract(epoch from now() - interval '1 day') / 600)::bigint and key like '%/600';
  delete from login.hits where bucket < floor(extract(epoch from now() - interval '1 hour') / 60)::bigint and key like '%/60' $$;
create or replace function public.unused_files() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(bucket_id, name)), '[]') from (
    select o.bucket_id, o.name from storage.objects o where o.bucket_id = 'photos' and o.created_at < now() - interval '1 hour'
      and not exists (select 1 from public.photos p where p.path = o.name) and not exists (select 1 from public.photos p where regexp_replace(p.path, '-l\.jpg$', '-s.jpg') = o.name)
    union all select o.bucket_id, o.name from storage.objects o where o.bucket_id = 'blurs' and o.created_at < now() - interval '1 hour' and not exists (select 1 from public.photos p where p.blur_path = o.name)
    union all select o.bucket_id, o.name from storage.objects o where o.bucket_id = 'selfies' and o.created_at < now() - interval '1 hour' and not exists (select 1 from public.verifications v where v.path = o.name)
    union all select o.bucket_id, o.name from storage.objects o where o.bucket_id = 'voice' and o.created_at < now() - interval '1 hour'
      and not exists (select 1 from public.prompts p where p.voice_path = o.name and private.owner_of(p.voice_path) = p.user_id) and not exists (select 1 from public.messages m where m.kind = 'voice' and split_part(m.body, ' ', 1) = o.name)
    union all select o.bucket_id, o.name from storage.objects o where o.bucket_id = 'exports' and o.created_at < now() - interval '3 days'
    limit 200) x $$;

-- ---------- lock everything, then open the minimum ----------
do $$ declare t text; f regprocedure; begin
  foreach t in array array['data_requests', 'email_counts', 'launch', 'quiz'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'admin\_%' or p.proname in ('knock_admin', 'ask_data')) loop
    execute format('revoke execute on function %s from public, anon', f); execute format('grant execute on function %s to authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'login\_%' or p.proname in ('data_copy', 'count_email', 'launch_next', 'launch_back', 'leave_interest', 'take_alerts', 'unused_files')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f); execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant select on public.quiz to authenticated;
revoke execute on function private.log_is_final(), private.halifax(), private.on_call(date), private.photo_again(), private.punish(uuid, text), private.ring_report(), private.my_files(), private.reported_voice() from public, anon, authenticated;
grant execute on function private.my_files(), private.reported_voice() to authenticated;
