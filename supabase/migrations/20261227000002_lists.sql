-- One question for the whole chat list, instead of one for each chat.
-- In each of my chats, the first game where they have answered more rounds than I have.
create function public.my_turns() returns table (match_id uuid, game text) language sql stable security definer set search_path = '' as $$
  select distinct on (g.match_id) g.match_id, g.game from public.game_answers g
  where g.match_id = any (array(select private.my_chats()))
  group by g.match_id, g.game
  having count(*) filter (where g.user_id <> (select auth.uid())) > count(*) filter (where g.user_id = (select auth.uid()))
  order by g.match_id, g.game limit 200 $$;
revoke execute on function public.my_turns() from public, anon;
grant execute on function public.my_turns() to authenticated;
