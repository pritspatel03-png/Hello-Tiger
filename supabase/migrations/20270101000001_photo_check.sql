-- Our own picture model looks at each new photo first. Clean ones are okayed, clearly nude ones go, and a person decides the rest.
alter table public.photos add column risk real check (risk between 0 and 1);   -- null: not looked at yet. Students can't write it: they were only granted four columns
revoke select on public.photos from authenticated;
grant select (user_id, slot, path, blur_path, created_at, okayed_at) on public.photos to authenticated;   -- nobody reads anyone's score
-- how sure the model was and what was decided. No photo, no name, no account: only to see if the limits are right
create table public.photo_scores (id bigint generated always as identity primary key, risk real not null check (risk between 0 and 1), kept boolean not null, by_person boolean not null, at timestamptz not null default now());
alter table public.photo_scores enable row level security;
revoke all on public.photo_scores from public, anon, authenticated;

create or replace function private.photo_again() returns trigger language plpgsql set search_path = '' as $$ begin new.okayed_at := null; new.risk := null; new.created_at := now(); return new; end $$;

-- only our server calls this. seen: when it started to download, so a file swapped in meanwhile isn't okayed too
create function public.photo_checked(who uuid, n smallint, file text, seen timestamptz, verdict text, p_risk real) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if verdict = 'ok' then update public.photos set okayed_at = least(seen, now()), risk = p_risk where user_id = who and slot = n and path = file and okayed_at is null and created_at <= seen;
  elsif verdict = 'no' then delete from public.photos where user_id = who and slot = n and path = file and okayed_at is null and created_at <= seen;
  elsif verdict = 'unsure' then update public.photos set risk = p_risk where user_id = who and slot = n and path = file and okayed_at is null and created_at <= seen;
  else raise exception 'not available'; end if;
  if not found then return false; end if;
  if verdict <> 'unsure' then insert into public.photo_scores (risk, kept, by_person) values (p_risk, verdict = 'ok', false); end if;
  return true;
end $$;
revoke execute on function public.photo_checked(uuid, smallint, text, timestamptz, text, real) from public, anon, authenticated;
grant execute on function public.photo_checked(uuid, smallint, text, timestamptz, text, real) to service_role;

-- as before, and it notes what the person decided next to what the model thought
create or replace function public.admin_photo(who uuid, n smallint, file text, ok boolean, seen timestamptz, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare r real; begin
  perform private.require_admin();
  if ok then update public.photos set okayed_at = least(seen, now()) where user_id = who and slot = n and path = file and okayed_at is null and created_at <= seen returning risk into r;
  else delete from public.photos where user_id = who and slot = n and path = file returning risk into r; end if;
  if not found then raise exception 'They changed that photo. Look again.'; end if;
  if r is not null then insert into public.photo_scores (risk, kept, by_person) values (r, ok, true); end if;
  perform private.log(case when ok then 'okay photo' else 'remove photo' end, who, reason);
end $$;
