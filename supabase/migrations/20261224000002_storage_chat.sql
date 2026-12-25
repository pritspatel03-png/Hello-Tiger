-- Private file buckets and live chat. Needs a real Supabase (local or hosted): the attack test uses a stand-in.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 600000, array['image/jpeg']),
  ('blurs', 'blurs', false, 20000, array['image/jpeg']),
  ('selfies', 'selfies', false, 600000, array['image/jpeg']),
  ('voice', 'voice', false, 600000, array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/webm']);

-- every file lives in a folder named after its owner
create function private.owner_of(name text) returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(name, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(name, '/', 1)::uuid end $$;
grant execute on function private.owner_of(text) to authenticated;

create policy "upload into my folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('photos', 'blurs', 'selfies', 'voice') and private.owner_of(name) = (select auth.uid()));
create policy "remove my files" on storage.objects for delete to authenticated
  using (bucket_id in ('photos', 'blurs', 'selfies', 'voice') and (private.owner_of(name) = (select auth.uid()) or (bucket_id = 'selfies' and private.is_admin())));
create policy "read files" on storage.objects for select to authenticated using (
  (bucket_id in ('photos', 'blurs', 'selfies', 'voice') and private.owner_of(name) = (select auth.uid()))
  or (bucket_id in ('blurs', 'voice') and private.can_see(private.owner_of(name)))
  or (bucket_id = 'photos' and private.can_see(private.owner_of(name)) and private.has_read(private.owner_of(name)))
  or (bucket_id in ('selfies', 'photos') and private.is_admin()));

-- new messages arrive live. Row rules on public.messages decide who receives them.
alter publication supabase_realtime add table public.messages;
