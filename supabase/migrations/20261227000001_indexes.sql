-- Speed only: who can see what stays the same, and every function here answers exactly what it did before.
-- On a live table that is already busy, make an index with CREATE INDEX CONCURRENTLY, by hand and outside a transaction.

create index if not exists matches_released on public.matches (released_at) where released_at is not null;   -- released() read every match until release, on every phone
create index if not exists codes_ticket on login.codes (code_hash) where purpose = 'ticket';   -- a new password read every code of the last two days

-- has any match been released? The earliest one answers that, and the index gives it straight away, before release and after
create or replace function public.released() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select min(released_at) from public.matches) <= now(), false) $$;

-- the match-morning lists: work out who has a match once, not once per person. They must finish inside the 4 second limit
create or replace function public.admin_push_tokens() returns text[] language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return array(select t.token from public.push_tokens t join public.private_details d on d.user_id = t.user_id and 'match' = any (d.alerts) join public.profiles p on p.id = t.user_id and p.status = 'active'
    where t.user_id in (select a from public.matches where released_at is not null union all select b from public.matches where released_at is not null));
end $$;
create or replace function public.admin_match_emails() returns text[] language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log('match-day email', null, 'match day');
  return array(select a.email from login.accounts a join public.profiles p on p.id = a.id and p.status = 'active'
    where a.id in (select m.a from public.matches m where m.released_at is not null union all select m.b from public.matches m where m.released_at is not null) order by a.email);
end $$;
-- everyone's answers in one pass, not one look-up per student. Built as json and turned into jsonb once at the end, which takes half the time
create or replace function public.admin_match_input() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'students', coalesce((select json_agg(json_build_object('id', p.id, 'year', p.year, 'gender', d.gender, 'wants', d.wants, 'hopingFor', d.hoping_for, 'free', d.free_slots, 'answers', coalesce(a.answers, '{}')))::jsonb
      from public.profiles p join public.private_details d on d.user_id = p.id
      left join (select user_id, json_object_agg(question_id, json_build_array(value, weight)) as answers from public.answers group by user_id) a on a.user_id = p.id
      where p.verified and p.status = 'active'), '[]'),
    'blocked', coalesce((with here as materialized (select id, private.email_hash(email) as hash from login.accounts where exists (select 1 from public.early_blocks))
      select jsonb_agg(jsonb_build_array(x.a, x.b)) from (select blocker as a, blocked as b from public.blocks union select e.blocker, h.id from public.early_blocks e join here h on h.hash = e.target_hash) x), '[]'),
    'crushes', private.mutual_crushes());
end $$;

-- saving 20,000 pairs asked blocked() about each one, close to the 4 second limit. Only someone who blocked can be in a blocked pair, so only those pairs are asked about
create or replace function public.admin_save_matches(pairs jsonb, reason text) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; begin
  perform private.require_admin();
  if exists (select 1 from public.matches where released_at is not null) then raise exception 'Matches are already released'; end if;
  delete from public.matches where released_at is null;
  with blockers as materialized (select blocker from public.blocks union select blocker from public.early_blocks)
  insert into public.matches (a, b, reasons)
    select least(x.a, x.b), greatest(x.a, x.b), x.reasons from jsonb_to_recordset(pairs) as x(a uuid, b uuid, reasons text[])
    where x.a in (select id from public.profiles where status = 'active') and x.b in (select id from public.profiles where status = 'active')
      and case when x.a in (select blocker from blockers) or x.b in (select blocker from blockers) then not private.blocked(x.a, x.b) else true end;
  get diagnostics n = row_count;
  if exists (select 1 from (select a as u from public.matches union all select b from public.matches) s group by u having count(*) > 3) then
    raise exception 'Someone has more than three';
  end if;
  perform private.log('save ' || n || ' matches', null, reason);
  return n;
end $$;

-- a key is never used before it was made, so the index on created_at finds the old ones without reading every key
create or replace function public.login_tidy() returns void language sql security definer set search_path = '' as $$
  delete from login.codes where created_at < now() - interval '2 days';
  delete from public.interest where confirmed_at is null and created_at < now() - interval '7 days';
  delete from login.refresh where used_at < now() - interval '7 days' and created_at < now() - interval '7 days';
  delete from login.sessions where ended_at < now() - interval '30 days' or expires_at < now();
  delete from login.hits where bucket < floor(extract(epoch from now() - interval '1 day') / 600)::bigint and key like '%/600' $$;
