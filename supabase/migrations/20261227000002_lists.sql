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

-- A 400 px copy of each photo sits next to the big one, x-l.jpg and x-s.jpg, for small spots on a page. The hourly clean-up must keep both.
-- Who may open it is decided by the folder, as before.
create or replace function public.unused_files() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(bucket_id, name)), '[]') from (select o.bucket_id, o.name from storage.objects o where o.created_at < now() - interval '1 hour' and case o.bucket_id
    when 'photos' then not exists (select 1 from public.photos p where p.user_id = private.owner_of(o.name) and o.name in (p.path, regexp_replace(p.path, '-l\.jpg$', '-s.jpg')))
    when 'blurs' then not exists (select 1 from public.photos p where p.user_id = private.owner_of(o.name) and p.blur_path = o.name)
    when 'selfies' then not exists (select 1 from public.verifications v where v.user_id = private.owner_of(o.name) and v.path = o.name)
    when 'voice' then not exists (select 1 from public.prompts p where p.user_id = private.owner_of(o.name) and p.voice_path = o.name) and not exists (select 1 from public.messages m where m.kind = 'voice' and split_part(m.body, ' ', 1) = o.name)
    else false end limit 200) x $$;
