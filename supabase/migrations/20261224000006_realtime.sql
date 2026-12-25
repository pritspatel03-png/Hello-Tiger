-- Hello Tiger: live chat. Run fourth, on Supabase only (it needs Supabase's own realtime schema).
-- Each phone listens to ONE private channel, "user:<their id>". The database posts new messages there.
create function private.tell_both() returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.matches; begin
  select * into m from public.matches where id = new.match_id;
  perform realtime.send(to_jsonb(new), 'message', 'user:' || m.a, true);
  perform realtime.send(to_jsonb(new), 'message', 'user:' || m.b, true);
  return null; end $$;
revoke execute on function private.tell_both() from public, anon, authenticated;
create trigger tell_both after insert on public.messages for each row execute function private.tell_both();
-- listen only to your own channel. No insert rule on purpose: phones can't post here, only the database can
create policy "my own channel" on realtime.messages for select to authenticated
  using ((select realtime.topic()) = 'user:' || (select auth.uid())::text and extension = 'broadcast');
-- the old way sent every change through one shared feed. The private channel above replaces it
alter publication supabase_realtime drop table public.messages;
