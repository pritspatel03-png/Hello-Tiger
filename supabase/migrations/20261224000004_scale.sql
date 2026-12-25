-- Hello Tiger: speed and limits. Run right after schema.sql, as the second migration.
-- Why each part is here, with before and after numbers: SCALE.md

-- ---------- 1. indexes ----------
-- chat pages read newest first, so this one index answers "last 50" and "50 older than this"
create index messages_chat on public.messages (match_id, id desc);
drop index if exists public.messages_match_id_created_at_idx;
create index messages_sender on public.messages (sender, created_at desc);          -- message limit, and deleting an account
create index busy_times_user on public.busy_times (user_id, starts_at);
create index events_next on public.events (starts_at) where approved_at is not null;
create index events_waiting on public.events (suggested_by, starts_at);
create index matches_waiting on public.matches (id) where released_at is null;      -- release button
-- every link to a person needs one, or deleting an account reads the whole table
create index game_answers_user on public.game_answers (user_id);
create index wheel_ideas_user on public.wheel_ideas (user_id);
create index wheel_spins_idea_by on public.wheel_spins (idea_by);
create index wheel_spins_spun_by on public.wheel_spins (spun_by);
create index half_photos_user on public.half_photos (user_id);
create index blocks_blocked on public.blocks (blocked);
create index calendar_shares_viewer on public.calendar_shares (viewer);
create index push_tokens_user on public.push_tokens (user_id, updated_at desc);
create index reports_reporter on public.reports (reporter, created_at desc);
create index reports_about on public.reports (about);
create index reports_open on public.reports (created_at) where closed_at is null;   -- admin queue
create index crushes_target on public.crushes (target_hash);
create index rope_board_best on public.rope_teams (best desc) where a_ok and b_ok and approved;

-- ---------- 2. rules that work out "who am I with" once, not once per row ----------
create function private.my_chats() returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.id from public.matches m, (select auth.uid() as id) u
  where u.id in (m.a, m.b) and m.mutual_at is not null and m.ended_at is null
    and private.is_active(m.a) and private.is_active(m.b) and not private.blocked(m.a, m.b) $$;
create function private.my_people() returns setof uuid language sql stable security definer set search_path = '' as $$
  select auth.uid() union all
  select case when m.a = u.id then m.b else m.a end from public.matches m, (select auth.uid() as id) u
  where u.id in (m.a, m.b) and m.released_at <= now() and m.ended_at is null
    and private.is_active(m.a) and private.is_active(m.b) and not private.blocked(m.a, m.b) $$;
revoke execute on function private.my_chats(), private.my_people() from public, anon;
grant execute on function private.my_chats(), private.my_people() to authenticated;

alter policy "in the chat" on public.messages using (match_id = any (array(select private.my_chats())));
alter policy "me or my match" on public.profiles using (id = any (array(select private.my_people())));
alter policy "read mine or my match" on public.prompts using (user_id = any (array(select private.my_people())));
alter policy "after I answered" on public.game_answers using (user_id = (select auth.uid())
  or (match_id = any (array(select private.my_chats())) and private.answered(match_id, game, round)));
alter policy "our wheel" on public.wheel_ideas using (match_id = any (array(select private.my_chats())));
alter policy "our spin" on public.wheel_spins using (match_id = any (array(select private.my_chats())));

-- ---------- 3. nothing without a size ----------
alter table public.profiles add check (char_length(faculty) <= 60), add check (char_length(year) <= 20);
alter table public.private_details add check (char_length(gender) <= 40), add check (char_length(hoping_for) <= 60),
  add check (cardinality(wants) <= 10 and char_length(array_to_string(wants, '')) <= 200);
alter table public.prompts add check (char_length(question) <= 120);
alter table public.answers add check (question_id between 1 and 40);
alter table public.game_answers add check (char_length(game) between 1 and 24), add check (round between 0 and 100);
alter table public.events add check (char_length(place) <= 80), add check (char_length(link) <= 300);
alter table public.reports add check (char_length(reason) <= 60), add check (cardinality(message_ids) <= 50);

-- ---------- 4. nobody can flood it ----------
create function private.not_too_many() returns trigger language plpgsql security definer set search_path = '' as $$
declare n integer; begin
  if tg_table_name = 'messages' then
    select count(*) into n from (select 1 from public.messages where sender = new.sender and created_at > now() - interval '10 seconds' limit 20) x;
    if n >= 20 then raise exception 'slow down' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'busy_times' then
    select count(*) into n from public.busy_times where user_id = new.user_id; if n >= 200 then raise exception 'calendar is full'; end if;
  elsif tg_table_name = 'reports' then
    select count(*) into n from public.reports where reporter = new.reporter and created_at > now() - interval '1 day';
    if n >= 20 then raise exception 'slow down'; end if;
  elsif tg_table_name = 'events' then        -- events added by an admin have no suggested_by, so they never count
    select count(*) into n from public.events where suggested_by = new.suggested_by and approved_at is null; if n >= 5 then raise exception 'too many waiting'; end if;
  elsif tg_table_name = 'game_answers' then
    select count(*) into n from public.game_answers where match_id = new.match_id and user_id = new.user_id; if n >= 1000 then raise exception 'too many'; end if;
  elsif tg_table_name = 'push_tokens' then   -- keep the five newest phones
    delete from public.push_tokens where token in (select token from public.push_tokens where user_id = new.user_id and token <> new.token order by updated_at desc offset 4);
  end if; return new; end $$;
revoke execute on function private.not_too_many() from public, anon, authenticated;
create trigger limits before insert on public.messages for each row execute function private.not_too_many();
create trigger limits before insert on public.busy_times for each row execute function private.not_too_many();
create trigger limits before insert on public.reports for each row execute function private.not_too_many();
create trigger limits before insert on public.events for each row execute function private.not_too_many();
create trigger limits before insert on public.game_answers for each row execute function private.not_too_many();
create trigger limits before insert on public.push_tokens for each row execute function private.not_too_many();

-- one slow request can never hold the database for long
alter role authenticated set statement_timeout = '4s';
alter role anon set statement_timeout = '2s';
notify pgrst, 'reload config';

-- ---------- 5. the same treatment for the tables this app added ----------
-- can_see() also closes a match that ran out without two yeses, so my_people() has to say the same
create or replace function private.my_people() returns setof uuid language sql stable security definer set search_path = '' as $$
  select auth.uid() union all
  select case when m.a = u.id then m.b else m.a end from public.matches m, (select auth.uid() as id) u
  where u.id in (m.a, m.b) and m.released_at <= now() and m.ended_at is null and (m.mutual_at is not null or m.expires_at > now())
    and private.is_active(m.a) and private.is_active(m.b) and not private.blocked(m.a, m.b) $$;
-- people whose photos I have unlocked by reading what they wrote
create function private.my_read() returns setof uuid language sql stable security definer set search_path = '' as $$
  select r.owner from public.prompt_reads r where r.viewer = (select auth.uid())
    and r.count >= (select count(*) from public.prompts p where p.user_id = r.owner) $$;
revoke execute on function private.my_read() from public, anon;
grant execute on function private.my_read() to authenticated;
alter policy "read mine or my match" on public.photos using (user_id = any (array(select private.my_people())));
alter policy "read mine or my match" on public.profile_songs using (user_id = any (array(select private.my_people())));
alter policy "read files" on storage.objects using (
  (bucket_id in ('photos', 'blurs', 'selfies', 'voice') and private.owner_of(name) = (select auth.uid()))
  or (bucket_id in ('blurs', 'voice') and private.owner_of(name) = any (array(select private.my_people())))
  or (bucket_id = 'photos' and private.owner_of(name) = any (array(select private.my_people())) and private.owner_of(name) = any (array(select private.my_read())))
  or (bucket_id in ('selfies', 'photos') and (select private.is_admin())));
create index prompt_reads_owner on public.prompt_reads (owner);
create index date_feedback_user on public.date_feedback (user_id);
create index verifications_waiting on public.verifications (created_at) where status = 'pending';
alter table public.photos add check (char_length(path) <= 120 and char_length(blur_path) <= 120);
alter table public.verifications add check (char_length(path) <= 120), add check (char_length(note) <= 500);
alter table public.prompts add check (char_length(voice_path) <= 120);
