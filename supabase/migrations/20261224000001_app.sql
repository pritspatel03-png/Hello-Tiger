-- Everything the app needs that the first schema does not have. Same rules: RLS everywhere, deny by default.

-- ---------- who may sign up ----------
-- Addresses that are not @dal.ca: your admin login, the store reviewer's demo account. Add by hand in the SQL editor.
create table private.allowed_emails (email text primary key check (email = lower(email)));
create function private.dal_only() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null or (lower(new.email) !~ '^[a-z]{2}[0-9]{6}@dal\.ca$'
    and not exists (select 1 from private.allowed_emails a where a.email = lower(new.email))) then
    raise exception 'Use your Dal email';
  end if;
  return new;
end $$;
create trigger dal_only before insert or update of email on auth.users for each row execute function private.dal_only();

-- ---------- profile details ----------
alter table public.private_details add column birth_date date, add column free_slots smallint[] not null default '{}';
alter table public.interest add column agreed_at timestamptz;
alter table public.prompts add column voice_path text;

create function private.adults_only() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.birth_date is null or new.birth_date > (current_date - interval '18 years')::date then raise exception 'You must be 18 or older'; end if;
  new.adult_confirmed_at := case when tg_op = 'UPDATE' then old.adult_confirmed_at else now() end;
  return new;
end $$;
create trigger adults_only before insert or update on public.private_details for each row execute function private.adults_only();

-- a finished (expired, never mutual) match no longer shows the other person
create or replace function private.can_see(other uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_active((select auth.uid())) and private.is_active(other) and not private.blocked((select auth.uid()), other) and exists (
    select 1 from public.matches m where m.released_at <= now() and m.ended_at is null and (m.mutual_at is not null or m.expires_at > now())
      and ((m.a = (select auth.uid()) and m.b = other) or (m.b = (select auth.uid()) and m.a = other))) $$;

-- ---------- photos, selfies, voice ----------
create table public.photos (
  user_id uuid references public.profiles on delete cascade, slot smallint check (slot between 1 and 3),
  path text not null, blur_path text not null, primary key (user_id, slot),
  check (path like user_id::text || '/%' and blur_path like user_id::text || '/%')
);
create table public.verifications (
  user_id uuid primary key references public.profiles on delete cascade, path text not null check (path like user_id::text || '/%'),
  pose text not null check (char_length(pose) <= 60), status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text, created_at timestamptz not null default now()
);
-- how many of their three prompts I have read. The real photo unlocks at three.
create table public.prompt_reads (
  viewer uuid references public.profiles on delete cascade, owner uuid references public.profiles on delete cascade,
  count smallint not null check (count between 0 and 3), primary key (viewer, owner)
);
alter table public.photos enable row level security;
alter table public.verifications enable row level security;
alter table public.prompt_reads enable row level security;
revoke all on public.photos, public.verifications, public.prompt_reads from anon, authenticated;
grant select, insert, update, delete on public.photos to authenticated;
grant select on public.verifications, public.prompt_reads to authenticated;
grant insert (user_id, path, pose) on public.verifications to authenticated;
grant delete on public.verifications to authenticated;
create policy "read mine or my match" on public.photos for select to authenticated using (user_id = (select auth.uid()) or private.can_see(user_id));
create policy "write mine" on public.photos for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change mine" on public.photos for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove mine" on public.photos for delete to authenticated using (user_id = (select auth.uid()));
create policy "my check" on public.verifications for select to authenticated using (user_id = (select auth.uid()));
create policy "send mine" on public.verifications for insert to authenticated with check (user_id = (select auth.uid()) and status = 'pending');
create policy "retry mine" on public.verifications for delete to authenticated using (user_id = (select auth.uid()) and status <> 'approved');
create policy "my reading" on public.prompt_reads for select to authenticated using (viewer = (select auth.uid()));

create function public.read_prompt(who uuid, n smallint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_see(who) or n is null or n not between 1 and 3 then raise exception 'not available'; end if;
  insert into public.prompt_reads values (auth.uid(), who, n)
  on conflict (viewer, owner) do update set count = greatest(public.prompt_reads.count, excluded.count);
end $$;
create function private.has_read(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.prompt_reads r where r.viewer = (select auth.uid()) and r.owner = who
    and r.count >= (select count(*) from public.prompts p where p.user_id = who)) $$;

-- the other person's contact, only after both said yes
create function public.match_contact(mid uuid) returns text language sql stable security definer set search_path = '' as $$
  select d.contact from public.matches m join public.private_details d on d.user_id = case when m.a = (select auth.uid()) then m.b else m.a end
  where m.id = mid and private.can_talk(mid) $$;

-- ---------- reports: only attach messages the other person really sent you ----------
create function private.my_report(about uuid, ids bigint[]) returns boolean language sql stable security definer set search_path = '' as $$
  select cardinality(ids) <= 50 and not exists (
    select 1 from unnest(ids) i where not exists (
      select 1 from public.messages msg join public.matches m on m.id = msg.match_id
      where msg.id = i and msg.sender = about and (select auth.uid()) in (m.a, m.b))) $$;
drop policy "report as me" on public.reports;
create policy "report as me" on public.reports for insert to authenticated
  with check (reporter = (select auth.uid()) and about <> (select auth.uid()) and private.my_report(about, message_ids));

-- ---------- account ----------
create function public.pause_me(paused boolean) returns void language sql security definer set search_path = '' as $$
  update public.profiles set status = case when paused then 'paused'::public.account_status else 'active'::public.account_status end
  where id = (select auth.uid()) and status in ('active', 'paused') $$;
-- banned people keep a keyed hash of their email so they cannot come back
create table private.ban_key (id boolean primary key default true check (id), key text not null default gen_random_uuid()::text || gen_random_uuid()::text);
insert into private.ban_key default values;
create table private.banned (hash text primary key);
create function private.email_hash(e text) returns text language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to((select key from private.ban_key) || lower(e), 'utf8')), 'hex') $$;
create function private.not_banned() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.banned where hash = private.email_hash(new.email)) then raise exception 'Use your Dal email'; end if;
  return new;
end $$;
create trigger not_banned before insert or update of email on auth.users for each row execute function private.not_banned();
-- the app deletes its own files first (storage API), then calls this
create function public.delete_me() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid()) $$;

-- ---------- admin. Every function needs the admins table AND two-step login ----------
create function private.require_admin() returns void language plpgsql security definer set search_path = '' as $$
begin if not private.is_admin() then raise exception 'not available'; end if; end $$;
create function private.log(action text, target uuid, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(reason), '') = '' then raise exception 'Give a reason'; end if;
  insert into public.admin_log (admin, action, target, reason) values (auth.uid(), action, target, reason);
end $$;

create function public.admin_stats() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'people', (select count(*) from public.profiles), 'verified', (select count(*) from public.profiles where verified and status = 'active'),
    'selfies', (select count(*) from public.verifications where status = 'pending'), 'reports', (select count(*) from public.reports where closed_at is null),
    'interest', (select count(*) from public.interest where confirmed_at is not null),
    'waiting', (select count(*) from public.matches where released_at is null), 'released', (select count(*) from public.matches where released_at is not null));
end $$;
create function public.admin_selfies() returns table (user_id uuid, first_name text, path text, pose text, photo text, created_at timestamptz) language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select v.user_id, p.first_name, v.path, v.pose, ph.path, v.created_at from public.verifications v
    join public.profiles p on p.id = v.user_id left join public.photos ph on ph.user_id = v.user_id and ph.slot = 1
    where v.status = 'pending' order by v.created_at limit 30;
end $$;
create function public.admin_verify(who uuid, ok boolean, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log(case when ok then 'verify' else 'reject selfie' end, who, reason);
  update public.profiles set verified = ok where id = who;
  update public.verifications set status = case when ok then 'approved' else 'rejected' end, note = reason where user_id = who;
end $$;
create function public.admin_reports() returns table (id uuid, about uuid, about_name text, reason text, details text, messages text[], created_at timestamptz) language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select r.id, r.about, p.first_name, r.reason, r.details,
      array(select m.body from public.messages m where m.id = any (r.message_ids) order by m.id), r.created_at
    from public.reports r left join public.profiles p on p.id = r.about where r.closed_at is null
    order by (r.reason = 'Under 18') desc, r.created_at limit 100;
end $$;
-- action: 'nothing', 'suspended' or 'banned'
create function public.admin_close_report(rid uuid, action text, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid; begin
  perform private.require_admin();
  if action not in ('nothing', 'suspended', 'banned') then raise exception 'not available'; end if;
  select r.about into who from public.reports r where r.id = rid;
  perform private.log('report: ' || action, who, reason);
  update public.reports set closed_at = now() where id = rid;
  if action <> 'nothing' and who is not null then
    update public.profiles set status = action::public.account_status where id = who;
    delete from public.push_tokens where user_id = who;
    delete from public.calendar_shares where owner = who or viewer = who;
    if action = 'banned' then
      insert into private.banned select private.email_hash(u.email) from auth.users u where u.id = who on conflict do nothing;
    end if;
  end if;
end $$;
create function public.admin_events() returns setof public.events language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select * from public.events where starts_at > now() - interval '1 day' order by approved_at nulls first, starts_at limit 200;
end $$;
create function public.admin_add_event(title text, place text, starts_at timestamptz, link text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log('add event', null, reason);
  insert into public.events (title, place, starts_at, link, approved_at) values (title, place, starts_at, nullif(link, ''), now());
end $$;
create function public.admin_event(eid uuid, ok boolean, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log(case when ok then 'approve event' else 'remove event' end, eid, reason);
  if ok then update public.events set approved_at = now() where id = eid; else delete from public.events where id = eid; end if;
end $$;
-- what the matcher reads. No names, no emails.
create function public.admin_match_input() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'year', p.year, 'gender', d.gender, 'wants', d.wants, 'hopingFor', d.hoping_for, 'free', d.free_slots,
        'answers', coalesce((select jsonb_object_agg(a.question_id, jsonb_build_array(a.value, a.weight)) from public.answers a where a.user_id = p.id), '{}')))
      from public.profiles p join public.private_details d on d.user_id = p.id where p.verified and p.status = 'active'), '[]'),
    'blocked', coalesce((select jsonb_agg(jsonb_build_array(blocker, blocked)) from public.blocks), '[]'));
end $$;
-- replaces the hidden matches. Refused once anything has been released.
create function public.admin_save_matches(pairs jsonb, reason text) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; begin
  perform private.require_admin();
  if exists (select 1 from public.matches where released_at is not null) then raise exception 'Matches are already released'; end if;
  delete from public.matches where released_at is null;
  insert into public.matches (a, b, reasons)
    select least(x.a, x.b), greatest(x.a, x.b), x.reasons from jsonb_to_recordset(pairs) as x(a uuid, b uuid, reasons text[])
    where not private.blocked(x.a, x.b) and private.is_active(x.a) and private.is_active(x.b);
  get diagnostics n = row_count;
  if exists (select 1 from (select a as u from public.matches union all select b from public.matches) s group by u having count(*) > 3) then
    raise exception 'Someone has more than three';
  end if;
  perform private.log('save ' || n || ' matches', null, reason);
  return n;
end $$;
create function public.admin_closed(message text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.log('closed message', null, reason);
  update public.app_config set closed_message = nullif(trim(message), '') where id;
end $$;
-- for the alert that goes out after release. The alert never says a name.
create function public.admin_push_tokens() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select t.token from public.push_tokens t where exists (
    select 1 from public.matches m where m.released_at is not null and t.user_id in (m.a, m.b));
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.blocked(uuid, uuid), private.is_active(uuid), private.can_see(uuid), private.can_talk(uuid), private.answered(uuid, text, smallint),
  private.is_admin(), private.has_read(uuid), private.my_report(uuid, bigint[]) to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.read_prompt(uuid, smallint), public.match_contact(uuid), public.pause_me(boolean), public.delete_me(),
  public.admin_stats(), public.admin_selfies(), public.admin_verify(uuid, boolean, text), public.admin_reports(), public.admin_close_report(uuid, text, text),
  public.admin_events(), public.admin_add_event(text, text, timestamptz, text, text), public.admin_event(uuid, boolean, text),
  public.admin_match_input(), public.admin_save_matches(jsonb, text), public.admin_closed(text, text), public.admin_push_tokens() to authenticated;

-- ---------- secret crush ----------
-- shortcut: the hash key lives in a private table. Move hashing to a server with its own key if the database is ever shared.
create function public.add_crush(email text) returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); e text := lower(trim(email)); n integer; begin
  if not private.is_active(me) or e !~ '^[a-z]{2}[0-9]{6}@dal\.ca$' or e = (select lower(u.email) from auth.users u where u.id = me) then raise exception 'not available'; end if;
  perform 1 from public.profiles where id = me for update;
  select count(*) into n from public.crushes where from_user = me;
  if n >= 3 then raise exception 'You have used all three'; end if;
  insert into public.crushes values (me, private.email_hash(e)) on conflict do nothing;
  return (select count(*) from public.crushes where from_user = me);
end $$;
create function public.my_crush_count() returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.crushes where from_user = (select auth.uid()) $$;
create function private.mutual_crushes() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(c.from_user, d.from_user)), '[]')
  from public.crushes c
  join auth.users cu on cu.id = c.from_user
  join public.crushes d on d.target_hash = private.email_hash(cu.email)
  join auth.users du on du.id = d.from_user
  where c.target_hash = private.email_hash(du.email) and c.from_user < d.from_user $$;
create or replace function public.admin_match_input() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'year', p.year, 'gender', d.gender, 'wants', d.wants, 'hopingFor', d.hoping_for, 'free', d.free_slots,
        'answers', coalesce((select jsonb_object_agg(a.question_id, jsonb_build_array(a.value, a.weight)) from public.answers a where a.user_id = p.id), '{}')))
      from public.profiles p join public.private_details d on d.user_id = p.id where p.verified and p.status = 'active'), '[]'),
    'blocked', coalesce((select jsonb_agg(jsonb_build_array(blocker, blocked)) from public.blocks), '[]'),
    'crushes', private.mutual_crushes());
end $$;

-- ---------- home page rate limit, server only ----------
alter table public.interest add column confirm_token uuid not null default gen_random_uuid();
create table private.hits (key text not null, at timestamptz not null default now());
create index on private.hits (key, at);
create function public.hit(k text, max integer) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from private.hits where at < now() - interval '15 minutes';
  insert into private.hits (key) values (k);
  return (select count(*) from private.hits where key = k) <= max;
end $$;

revoke execute on function private.mutual_crushes() from public, anon, authenticated;
revoke execute on function public.add_crush(text), public.my_crush_count(), public.hit(text, integer) from public, anon, authenticated;
grant execute on function public.add_crush(text), public.my_crush_count() to authenticated;

-- has release happened? Lets someone with no match see "not this round" instead of waiting forever
create function public.released() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.matches where released_at <= now()) $$;
create function public.drop_push_token(t text) returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = t and user_id = (select auth.uid()) $$;
revoke execute on function public.released(), public.drop_push_token(text) from public, anon;
grant execute on function public.released(), public.drop_push_token(text) to authenticated;
