-- Up to 20 new people in every run, more runs after a release, seven days to answer, and three superlikes a week.

alter table public.matches add column a_super timestamptz, add column b_super timestamptz;   -- when they sent a superlike. Counted here, so it can't be faked

-- ---------- lists that stay quick with hundreds of matches ----------
-- everyone a block keeps from me, either way, worked out once. blocked() asked about each match took 1.3 seconds with 600 of them
create function private.my_hidden() returns setof uuid language sql stable security definer set search_path = '' as $$
  select blocked from public.blocks where blocker = (select auth.uid())
  union all select blocker from public.blocks where blocked = (select auth.uid())
  union all select e.blocker from public.early_blocks e where e.target_hash = (select private.email_hash(a.email) from login.accounts a where a.id = (select auth.uid()))
  union all select a.id from login.accounts a where exists (select 1 from public.early_blocks where blocker = (select auth.uid()))
    and a.id in (select m.b from public.matches m where m.a = (select auth.uid()) union all select m.a from public.matches m where m.b = (select auth.uid()))
    and private.email_hash(a.email) in (select target_hash from public.early_blocks where blocker = (select auth.uid())) $$;
-- my released matches that nobody ended or blocked, with an active person on each side, seen from my side
create function private.my_side() returns table (id uuid, other uuid, reasons text[], released_at timestamptz, expires_at timestamptz, my_answer boolean, mutual_at timestamptz, superliked boolean) language sql stable security definer set search_path = '' as $$
  select x.* from (
    select m.id, m.b, m.reasons, m.released_at, m.expires_at, m.a_yes, m.mutual_at, m.b_super is not null from public.matches m where m.a = (select auth.uid()) and m.released_at <= now() and m.ended_at is null
    union all select m.id, m.a, m.reasons, m.released_at, m.expires_at, m.b_yes, m.mutual_at, m.a_super is not null from public.matches m where m.b = (select auth.uid()) and m.released_at <= now() and m.ended_at is null
  ) x (id, other, reasons, released_at, expires_at, my_answer, mutual_at, superliked) join public.profiles p on p.id = x.other and p.status = 'active'
  where (select private.is_active((select auth.uid()))) and x.other <> all (array(select private.my_hidden())) $$;
revoke execute on function private.my_hidden(), private.my_side() from public, anon, authenticated;

create or replace function private.my_people() returns setof uuid language sql stable security definer set search_path = '' as $$
  select auth.uid() union all select other from private.my_side() where mutual_at is not null or expires_at > now() $$;
create or replace function private.my_chats() returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from private.my_side() where mutual_at is not null $$;

-- One page, at most 191 rows (the web API stops at 200): 50 to answer, 40 I said yes to, 100 chats with the latest first, and the last one I answered,
-- so the app can tell "you've answered everyone" from "nobody this round". Answered ones leave the first 50, so asking again gives the next.
-- `superliked` is the only thing it says about their answer, because they chose to tell. A plain yes shows nothing, and does not change the order
drop function public.my_matches();
create function public.my_matches() returns table (id uuid, other uuid, reasons text[], expires_at timestamptz, my_answer boolean, mutual boolean, released_at timestamptz, superliked boolean) language sql stable security definer set search_path = '' as $$
  with mine as materialized (select * from private.my_side())
  select x.id, x.other, x.reasons, x.expires_at, x.my_answer, x.mutual_at is not null, x.released_at, x.superliked from (
    (select * from mine where mutual_at is null and my_answer is null and expires_at > now() order by superliked desc, released_at desc, id limit 50)
    union all (select * from mine where mutual_at is null and my_answer and expires_at > now() order by released_at desc, id limit 40)
    union all (select m.* from mine m left join lateral (select g.created_at from public.messages g where g.match_id = m.id order by g.id desc limit 1) l on true where m.mutual_at is not null order by coalesce(l.created_at, m.mutual_at) desc, m.id limit 100)
    union all (select * from mine where mutual_at is null and (not my_answer or (my_answer and expires_at <= now())) order by released_at desc, id limit 1)) x
  order by (x.superliked and x.my_answer is null) desc, x.released_at desc, x.id $$;
create or replace function public.my_chat_list() returns table (match_id uuid, kind text, body text, mine boolean, at timestamptz, unread boolean) language sql stable security definer set search_path = '' as $$
  select c.id, l.kind, left(l.body, 200), l.sender = (select auth.uid()), l.created_at, l.sender <> (select auth.uid()) and l.id > coalesce(r.last_id, 0)
  from private.my_chats() c(id)
  join lateral (select m.id, m.kind, m.body, m.sender, m.created_at from public.messages m where m.match_id = c.id order by m.id desc limit 1) l on true
  left join public.chat_reads r on r.match_id = c.id and r.user_id = (select auth.uid()) order by l.id desc limit 200 $$;

-- ---------- yes, no and superlike ----------
-- the ones sent in the last seven days
create function private.superlikes(who uuid) returns table (at timestamptz) language sql stable security definer set search_path = '' as $$
  select a_super from public.matches where a = who and a_super > now() - interval '7 days' union all select b_super from public.matches where b = who and b_super > now() - interval '7 days' $$;
-- the row locks stop two taps at the same moment: mine from sending a fourth superlike, ours from missing each other
create function private.answer(mid uuid, yes boolean, super boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.matches; me uuid := auth.uid(); begin
  if super then perform 1 from public.profiles where id = me for no key update; end if;
  select * into m from public.matches where id = mid for update;
  if m.id is null or me is null or yes is null or me not in (m.a, m.b) or m.released_at is null or m.released_at > now() or m.expires_at < now() or m.ended_at is not null
    or not private.is_active(me) or private.blocked(m.a, m.b) then raise exception 'not available'; end if;
  if (me = m.a and m.a_yes is not null) or (me = m.b and m.b_yes is not null) then raise exception 'already answered'; end if;
  if super then
    if not private.is_active(case when me = m.a then m.b else m.a end) then raise exception 'not available'; end if;
    if (select count(*) from private.superlikes(me)) >= 3 then raise exception 'no superlikes left'; end if;
    if me = m.a then m.a_super := now(); else m.b_super := now(); end if;
  end if;
  if me = m.a then m.a_yes := yes; else m.b_yes := yes; end if;
  update public.matches set a_yes = m.a_yes, b_yes = m.b_yes, a_super = m.a_super, b_super = m.b_super, mutual_at = case when m.a_yes and m.b_yes then now() end where id = mid;
  return coalesce(m.a_yes and m.b_yes, false); end $$;
create or replace function public.respond(mid uuid, yes boolean) returns boolean language sql security definer set search_path = '' as $$ select private.answer(mid, yes, false) $$;
-- a yes that they are told about: my card comes first on their phone, highlighted
create function public.superlike(mid uuid) returns boolean language sql security definer set search_path = '' as $$ select private.answer(mid, true, true) $$;
-- how many are left, and when the next one comes back
create function public.my_superlikes() returns table (remaining integer, next_at timestamptz) language sql stable security definer set search_path = '' as $$
  select greatest(0, 3 - count(*))::integer, min(at) + interval '7 days' from private.superlikes((select auth.uid())) $$;

-- ---------- the match run, as often as you like ----------
-- every pair that was ever released, as { someone: [everyone they met] }, so the matcher can skip them. Each pair is there once
create function public.admin_past_pairs() returns jsonb language plpgsql security definer set search_path = '' set statement_timeout = '30s' as $$
begin
  perform private.require_admin();
  return coalesce((select json_object_agg(a, met)::jsonb from (select a, json_agg(b) as met from public.matches where released_at is not null group by a) x), '{}');
end $$;
-- swaps out the hidden pairs only. A pair that was ever released stays as it is and never comes again
create or replace function public.admin_save_matches(pairs jsonb, reason text) returns integer language plpgsql security definer set search_path = '' set statement_timeout = '30s' as $$
declare n integer; begin
  perform private.require_admin();
  delete from public.matches where released_at is null;
  with blockers as materialized (select blocker from public.blocks union select blocker from public.early_blocks)
  insert into public.matches (a, b, reasons)
    select least(x.a, x.b), greatest(x.a, x.b), x.reasons from jsonb_to_recordset(pairs) as x(a uuid, b uuid, reasons text[])
    where x.a in (select id from public.profiles where status = 'active') and x.b in (select id from public.profiles where status = 'active')
      and case when x.a in (select blocker from blockers) or x.b in (select blocker from blockers) then not private.blocked(x.a, x.b) else true end
    on conflict (a, b) do nothing;
  get diagnostics n = row_count;
  if exists (select 1 from (select a as u from public.matches where released_at is null union all select b from public.matches where released_at is null) s group by u having count(*) > 20) then
    raise exception 'Someone has more than 20 new people';
  end if;
  perform private.log('save ' || n || ' matches', null, reason);
  return n;
end $$;
create or replace function public.admin_release(reason text) returns integer language plpgsql security definer set search_path = '' set statement_timeout = '30s' as $$
declare n integer; begin
  if not private.is_admin() then raise exception 'not available'; end if;
  update public.matches set released_at = now(), expires_at = now() + interval '7 days' where released_at is null; get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing to release'; end if;   -- a second press must not send the alerts and emails again
  -- already marked as pushed: the match-day alert and email go out in their own batch
  insert into public.alerts (user_id, kind, pushed_at) select u, 'match', now() from (select a as u from public.matches where released_at = now() union select b from public.matches where released_at = now()) x
    on conflict (user_id, kind, coalesce(match_id, '00000000-0000-0000-0000-000000000000')) where seen_at is null do update set created_at = now(), pushed_at = now();
  insert into public.admin_log (admin, action, reason) values (auth.uid(), 'release ' || n, reason); return n; end $$;

-- only the people with someone new in the latest release hear about it
create function private.just_released() returns setof uuid language sql stable security definer set search_path = '' as $$
  with last as materialized (select a, b from public.matches where released_at = (select max(released_at) from public.matches)) select a from last union select b from last $$;
create or replace function public.admin_push_tokens() returns text[] language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return array(select t.token from public.push_tokens t join public.private_details d on d.user_id = t.user_id and 'match' = any (d.alerts) join public.profiles p on p.id = t.user_id and p.status = 'active' where t.user_id in (select private.just_released()));
end $$;
create or replace function public.admin_match_emails() returns text[] language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log('match-day email', null, 'match day');
  return array(select a.email from login.accounts a join public.profiles p on p.id = a.id and p.status = 'active' where a.id in (select private.just_released()) order by a.email);
end $$;

revoke execute on function private.superlikes(uuid), private.answer(uuid, boolean, boolean), private.just_released() from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['my_matches()', 'superlike(uuid)', 'my_superlikes()', 'admin_past_pairs()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop; end $$;
