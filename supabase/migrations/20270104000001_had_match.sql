-- With nobody left to show, the app asks if I ever had a match, so it never says "we didn't find someone" to a person whose matches ran out or ended.
-- It only says yes or no: not who, and not why it ended
create function public.had_match() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.matches where a = (select auth.uid()) and released_at <= now()) or exists (select 1 from public.matches where b = (select auth.uid()) and released_at <= now()) $$;
revoke execute on function public.had_match() from public, anon;
grant execute on function public.had_match() to authenticated;
