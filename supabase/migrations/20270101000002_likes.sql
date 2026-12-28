-- 25 yeses a day each, new ones at midnight in Halifax. Passes are free, and superlikes keep their own three a week.
alter table public.matches add column a_yes_at timestamptz, add column b_yes_at timestamptz;   -- when they said a normal yes. Counted here, so it can't be faked
create function private.likes_left(who uuid) returns integer language sql stable security definer set search_path = '' as $$
  with d as (select date_trunc('day', now() at time zone 'America/Halifax') at time zone 'America/Halifax' as t)
  select greatest(0, 25 - (select count(*) from public.matches, d where a = who and a_yes_at >= d.t) - (select count(*) from public.matches, d where b = who and b_yes_at >= d.t))::integer $$;
revoke execute on function private.likes_left(uuid) from public, anon, authenticated;

-- as before, plus the count. The lock on my own row stops two taps at once from both being the 25th
create or replace function private.answer(mid uuid, yes boolean, super boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.matches; me uuid := auth.uid(); begin
  if yes then perform 1 from public.profiles where id = me for no key update; end if;
  select * into m from public.matches where id = mid for update;
  if m.id is null or me is null or yes is null or me not in (m.a, m.b) or m.released_at is null or m.released_at > now() or m.expires_at < now() or m.ended_at is not null
    or not private.is_active(me) or private.blocked(m.a, m.b) then raise exception 'not available'; end if;
  if (me = m.a and m.a_yes is not null) or (me = m.b and m.b_yes is not null) then raise exception 'already answered'; end if;
  if super then
    if not private.is_active(case when me = m.a then m.b else m.a end) then raise exception 'not available'; end if;
    if (select count(*) from private.superlikes(me)) >= 3 then raise exception 'no superlikes left'; end if;
    if me = m.a then m.a_super := now(); else m.b_super := now(); end if;
  elsif yes then
    if private.likes_left(me) = 0 then raise exception 'no likes left'; end if;
    if me = m.a then m.a_yes_at := now(); else m.b_yes_at := now(); end if;
  end if;
  if me = m.a then m.a_yes := yes; else m.b_yes := yes; end if;
  update public.matches set a_yes = m.a_yes, b_yes = m.b_yes, a_super = m.a_super, b_super = m.b_super, a_yes_at = m.a_yes_at, b_yes_at = m.b_yes_at, mutual_at = case when m.a_yes and m.b_yes then now() end where id = mid;
  return coalesce(m.a_yes and m.b_yes, false); end $$;

-- one question for both numbers. An older app just ignores the new one
drop function public.my_superlikes();
create function public.my_superlikes() returns table (remaining integer, next_at timestamptz, likes integer) language sql stable security definer set search_path = '' as $$
  select greatest(0, 3 - count(*))::integer, min(at) + interval '7 days', private.likes_left((select auth.uid())) from private.superlikes((select auth.uid())) $$;
revoke execute on function public.my_superlikes() from public, anon;
grant execute on function public.my_superlikes() to authenticated;
