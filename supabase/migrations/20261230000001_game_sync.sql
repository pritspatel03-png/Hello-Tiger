-- Games two matches play together: opening one brings the other person in, leaving closes it for both. Same rules: closed by default.
-- One live session per match. No grants at all: phones only use the functions below, and hear about changes on their own private channel.
create table public.game_sessions (
  id uuid primary key default gen_random_uuid(), match_id uuid not null references public.matches on delete cascade,
  game text not null check (game in ('rope', 'half', 'flags', 'guess', 'draw', 'hot', 'deep', 'bingo', 'this', 'dare', 'truths', 'finish', 'wheel')),
  opener uuid not null references public.profiles on delete cascade, created_at timestamptz not null default now(),
  joined_at timestamptz, ended_at timestamptz, opener_left boolean,     -- opener_left is empty when nobody left: a block or an unmatch ended it
  opener_seen timestamptz not null default now(), joiner_seen timestamptz -- each phone says "still here" every few seconds
);
create unique index game_sessions_live on public.game_sessions (match_id) where ended_at is null;
create index game_sessions_match on public.game_sessions (match_id, created_at);
create index game_sessions_opener on public.game_sessions (opener);
alter table public.game_sessions enable row level security;
revoke all on public.game_sessions from anon, authenticated;

create function private.game_card(s public.game_sessions) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'match_id', s.match_id, 'game', s.game, 'opener', s.opener, 'joined_at', s.joined_at, 'ended_at', s.ended_at, 'opener_left', s.opener_left) $$;
-- quiet for 20 seconds means gone
create function private.gone(seen timestamptz) returns boolean language sql stable set search_path = '' as $$ select seen is null or seen < now() - interval '20 seconds' $$;

-- Opens a game. The first one to open wins: a second open in the same match joins that game, whichever they asked for.
create function public.open_game(mid uuid, what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions; me uuid := auth.uid(); begin
  perform 1 from public.matches where id = mid and me in (a, b) for update;   -- two opens at once wait for each other here
  if not private.can_talk(mid) then raise exception 'not available'; end if;
  select * into s from public.game_sessions where match_id = mid and ended_at is null;
  if s.id is not null then
    if (s.opener = me and s.joined_at is null and s.game = what) or not private.gone(case when s.opener = me then s.joiner_seen else s.opener_seen end) then return public.in_game(s.id); end if;
    update public.game_sessions set ended_at = now(), opener_left = not (opener = me and joined_at is not null) where id = s.id;
  end if;
  -- nobody can keep pulling at someone's screen
  if (select count(*) from public.game_sessions where match_id = mid and opener = me and created_at > now() - interval '1 minute') >= 4
    or (select count(*) from public.game_sessions where match_id = mid and opener = me and created_at > now() - interval '1 hour') >= 30 then raise exception 'slow down'; end if;
  delete from public.game_sessions where match_id = mid and ended_at is not null and created_at < now() - interval '1 hour';
  insert into public.game_sessions (match_id, game, opener) values (mid, what, me) returning * into s;
  return private.game_card(s) || jsonb_build_object('first', (select a = me from public.matches where id = mid)); end $$;
-- "I'm in this game." The other person's first call joins it, and later ones say still here. If the other phone went quiet, it ends.
create function public.in_game(sid uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions; me uuid := auth.uid(); begin
  select * into s from public.game_sessions where id = sid and private.other_in(match_id, me) is not null for update;
  if s.id is null or not private.can_talk(s.match_id) then raise exception 'not available'; end if;
  if s.ended_at is null then
    if s.opener = me then
      if s.joined_at is not null and private.gone(s.joiner_seen) then update public.game_sessions set ended_at = now(), opener_left = false where id = sid returning * into s;
      else update public.game_sessions set opener_seen = now() where id = sid; end if;
    elsif private.gone(s.opener_seen) then update public.game_sessions set ended_at = now(), opener_left = true where id = sid returning * into s;
    elsif s.joined_at is null then update public.game_sessions set joined_at = now(), joiner_seen = now() where id = sid returning * into s;
    else update public.game_sessions set joiner_seen = now() where id = sid; end if;
  end if;
  return private.game_card(s) || jsonb_build_object('first', (select a = me from public.matches where id = s.match_id)); end $$;
-- Someone who never joined can't close it for the one who is playing
create function public.leave_game(sid uuid) returns void language sql security definer set search_path = '' as $$
  update public.game_sessions set ended_at = now(), opener_left = opener = (select auth.uid())
  where id = sid and ended_at is null and private.other_in(match_id, (select auth.uid())) is not null and (joined_at is not null or opener = (select auth.uid())) $$;
-- after being offline: is someone waiting for me in a game?
create function public.waiting_game() returns jsonb language sql stable security definer set search_path = '' as $$
  select private.game_card(s) from public.game_sessions s where s.match_id = any (array(select private.my_chats())) and s.ended_at is null and s.joined_at is null
    and s.opener <> (select auth.uid()) and not private.gone(s.opener_seen) order by s.created_at desc limit 1 $$;

-- opened, joined or ended: tell both phones. "Still here" tells nobody
create function private.tell_game() returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.matches; begin
  select * into m from public.matches where id = new.match_id;
  if m.id is null then return null; end if;
  perform realtime.send(private.game_card(new), 'game', 'user:' || m.a, true); perform realtime.send(private.game_card(new), 'game', 'user:' || m.b, true); return null; end $$;
create trigger tell_game after insert or update of joined_at, ended_at on public.game_sessions for each row execute function private.tell_game();
create function private.end_games() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  update public.game_sessions set ended_at = now() where match_id = new.id and ended_at is null; return null; end $$;
create trigger end_games after update of ended_at on public.matches for each row when (new.ended_at is not null) execute function private.end_games();

-- They answered, spun, added an idea or joined the photo: only says "look again", never what it was. The rules on each table still decide what I may see
create function private.tell_turn() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(coalesce(new, old)); who uuid; begin
  who := private.other_in((r ->> 'match_id')::uuid, coalesce(r ->> 'spun_by', r ->> 'user_id')::uuid);
  if who is not null then perform realtime.send(jsonb_build_object('match_id', r ->> 'match_id'), 'turn', 'user:' || who, true); end if; return null; end $$;
create trigger tell_turn after insert on public.game_answers for each row execute function private.tell_turn();
create trigger tell_turn after insert or delete on public.wheel_ideas for each row execute function private.tell_turn();
create trigger tell_turn after insert or update on public.wheel_spins for each row execute function private.tell_turn();
create trigger tell_turn after update of joined_at on public.half_photos for each row execute function private.tell_turn();

-- the line between two phones in the same game (which card, which way a thumb points). Nothing on it is saved, and it closes with the game
create function private.my_games() returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from public.game_sessions where match_id = any (array(select private.my_chats())) and joined_at is not null and ended_at is null $$;
create policy "hear my game" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select realtime.topic()) = any (array(select 'play:' || x from private.my_games() x)));
create policy "play my game" on realtime.messages for insert to authenticated with check (extension = 'broadcast' and (select realtime.topic()) = any (array(select 'play:' || x from private.my_games() x)));

revoke execute on function private.game_card(public.game_sessions), private.gone(timestamptz), private.tell_game(), private.end_games(), private.tell_turn(), private.my_games() from public, anon, authenticated;
grant execute on function private.my_games() to authenticated;
revoke execute on function public.open_game(uuid, text), public.in_game(uuid), public.leave_game(uuid), public.waiting_game() from public, anon;
grant execute on function public.open_game(uuid, text), public.in_game(uuid), public.leave_game(uuid), public.waiting_game() to authenticated;
