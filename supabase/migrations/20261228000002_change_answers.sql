-- Someone already on the list can fill in the form again to change their answers.
-- Anyone can type anyone's Dal email, so the new answers wait here until the link sent to that inbox is opened.
alter table public.interest add column next jsonb check (char_length(next::text) <= 300);

create or replace function public.login_interest(p_email text, p_name text, p_want text, p_age integer, p_device text, p_hash text) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  update public.interest set next = jsonb_build_object('name', p_name, 'want', p_want, 'age', p_age, 'device', p_device), confirm_hash = p_hash, created_at = now() where email = p_email and confirmed_at is not null;
  if found then return true; end if;
  insert into public.interest as i (email, first_name, want, age, device, confirm_hash) values (p_email, p_name, p_want, p_age, p_device, p_hash)
  on conflict (email) do update set first_name = excluded.first_name, want = excluded.want, age = excluded.age, device = excluded.device, confirm_hash = excluded.confirm_hash, created_at = now() where i.confirmed_at is null; return found; end $$;

create or replace function public.login_interest_confirm(p_hash text) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  update public.interest set first_name = coalesce(next->>'name', first_name), want = coalesce(next->>'want', want), age = coalesce((next->>'age')::smallint, age), device = coalesce(next->>'device', device),
    next = null, confirmed_at = coalesce(confirmed_at, now()), confirm_hash = null where confirm_hash = p_hash and created_at > now() - interval '7 days'; return found; end $$;
