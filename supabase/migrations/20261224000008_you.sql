-- Your own email, crushes you can change until sign-ups close, and blocking someone before you ever match.

create function public.my_email() returns text language sql stable security definer set search_path = '' as $$ select email from login.accounts where id = (select auth.uid()) $$;
-- two letters are enough for you to remember who it was, and too few for anyone else
create function private.hint(e text) returns text language sql immutable set search_path = '' as $$ select left(e, 2) || '•••••@dal.ca' $$;

-- ---------- crushes ----------
alter table public.crushes add column id uuid not null default gen_random_uuid() unique, add column hint text not null default '••••••@dal.ca' check (char_length(hint) <= 20);
create function private.crushes_open() returns boolean language sql stable security definer set search_path = '' as $$ select coalesce((select signups_close > now() from public.app_config), true) $$;
create or replace function public.add_crush(email text) returns integer language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); e text := lower(trim(email)); n integer; begin
  if not private.is_active(me) or not private.crushes_open() or e !~ '^[a-z]{2}[0-9]{6}@dal\.ca$' or e = (select a.email from login.accounts a where a.id = me) then raise exception 'not available'; end if;
  perform 1 from public.profiles where id = me for update;
  select count(*) into n from public.crushes where from_user = me;
  if n >= 3 then raise exception 'You have used all three'; end if;
  insert into public.crushes (from_user, target_hash, hint) values (me, private.email_hash(e), private.hint(e)) on conflict do nothing;
  return (select count(*) from public.crushes where from_user = me);
end $$;
create function public.my_crushes() returns table (id uuid, hint text) language sql stable security definer set search_path = '' as $$
  select c.id, c.hint from public.crushes c where c.from_user = (select auth.uid()) $$;
create function public.drop_crush(cid uuid) returns void language plpgsql security definer set search_path = '' as $$ begin
  if not private.crushes_open() then raise exception 'not available'; end if;
  delete from public.crushes where id = cid and from_user = auth.uid(); end $$;

-- ---------- block an email. It answers the same whether or not that person is here ----------
create table public.early_blocks (
  id uuid primary key default gen_random_uuid(), blocker uuid not null references public.profiles on delete cascade, target_hash text not null check (char_length(target_hash) = 64),
  hint text not null check (char_length(hint) <= 20), created_at timestamptz not null default now(), unique (blocker, target_hash)
);
create index early_blocks_target on public.early_blocks (target_hash);
alter table public.early_blocks enable row level security; revoke all on public.early_blocks from anon, authenticated;

create or replace function private.blocked(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = x and blocked = y) or (blocker = y and blocked = x))
    or exists (select 1 from public.early_blocks e join login.accounts a on a.id = y where e.blocker = x and e.target_hash = private.email_hash(a.email))
    or exists (select 1 from public.early_blocks e join login.accounts a on a.id = x where e.blocker = y and e.target_hash = private.email_hash(a.email)) $$;
create function public.block_email(email text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); e text := lower(trim(email)); begin
  if not private.is_active(me) or e !~ '^[a-z]{2}[0-9]{6}@dal\.ca$' or e = (select a.email from login.accounts a where a.id = me) then raise exception 'not available'; end if;
  perform 1 from public.profiles where id = me for update;
  if (select count(*) from public.early_blocks where blocker = me) >= 50 then raise exception 'not available'; end if;
  insert into public.early_blocks (blocker, target_hash, hint) values (me, private.email_hash(e), private.hint(e)) on conflict do nothing; end $$;
create function public.my_blocks() returns table (id uuid, who text, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select b.blocked, coalesce(p.first_name, 'Someone'), b.created_at from public.blocks b left join public.profiles p on p.id = b.blocked where b.blocker = (select auth.uid())
  union all select e.id, e.hint, e.created_at from public.early_blocks e where e.blocker = (select auth.uid()) order by 3 desc limit 100 $$;
-- a match that ended when you blocked stays ended. This only means you could meet again in a later round
create function public.unblock(bid uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker = (select auth.uid()) and blocked = bid;
  delete from public.early_blocks where blocker = (select auth.uid()) and id = bid $$;

create or replace function public.admin_match_input() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'students', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'year', p.year, 'gender', d.gender, 'wants', d.wants, 'hopingFor', d.hoping_for, 'free', d.free_slots,
        'answers', coalesce((select jsonb_object_agg(a.question_id, jsonb_build_array(a.value, a.weight)) from public.answers a where a.user_id = p.id), '{}')))
      from public.profiles p join public.private_details d on d.user_id = p.id where p.verified and p.status = 'active'), '[]'),
    'blocked', coalesce((with here as materialized (select id, private.email_hash(email) as hash from login.accounts where exists (select 1 from public.early_blocks))
      select jsonb_agg(jsonb_build_array(x.a, x.b)) from (select blocker as a, blocked as b from public.blocks union select e.blocker, h.id from public.early_blocks e join here h on h.hash = e.target_hash) x), '[]'),
    'crushes', private.mutual_crushes());
end $$;

revoke execute on function private.hint(text), private.crushes_open() from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['my_email()', 'my_crushes()', 'drop_crush(uuid)', 'block_email(text)', 'my_blocks()', 'unblock(uuid)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop; end $$;
