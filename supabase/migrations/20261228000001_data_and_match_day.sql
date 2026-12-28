-- "Download my data" in one request. The web API cuts every list at 200 rows, so long chats were missing the rest.
-- security invoker on purpose: it runs with the student's own rules, so it can never show more than the app can.
create function public.my_data() returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select jsonb_agg(to_jsonb(x)) from (select first_name, faculty, year, verified, created_at from public.profiles where id = (select auth.uid())) x),
    'details', (select jsonb_agg(to_jsonb(x)) from (select gender, wants, hoping_for, birth_date, contact, free_slots from public.private_details where user_id = (select auth.uid())) x),
    'prompts', (select jsonb_agg(to_jsonb(x)) from (select question, answer from public.prompts where user_id = (select auth.uid()) order by slot) x),
    'answers', (select jsonb_agg(to_jsonb(x)) from (select question_id, value from public.answers where user_id = (select auth.uid()) order by question_id) x),
    'messages', (select jsonb_agg(to_jsonb(x)) from (select kind, body, created_at from public.messages where sender = (select auth.uid()) order by id) x),
    'games', (select jsonb_agg(to_jsonb(x)) from (select game, round, answer from public.game_answers where user_id = (select auth.uid()) order by game, round) x),
    'busy', (select jsonb_agg(to_jsonb(x)) from (select starts_at, ends_at, label from public.busy_times where user_id = (select auth.uid()) order by starts_at) x),
    'songs', (select jsonb_agg(to_jsonb(x)) from (select song from public.profile_songs where user_id = (select auth.uid()) order by slot) x),
    'saved events', (select jsonb_agg(to_jsonb(x)) from (select event_id from public.saved_events where user_id = (select auth.uid())) x),
    'feedback', (select jsonb_agg(to_jsonb(x)) from (select outcome, note, created_at from public.date_feedback where user_id = (select auth.uid())) x)) $$;
revoke execute on function public.my_data() from public, anon;
grant execute on function public.my_data() to authenticated;

-- These run a few times, by an admin only, and took 2 to 3 seconds with 20,000 students. Everyone else keeps the 4 second limit.
alter function public.admin_match_input() set statement_timeout = '30s';
alter function public.admin_save_matches(jsonb, text) set statement_timeout = '30s';
alter function public.admin_release(text) set statement_timeout = '30s';
