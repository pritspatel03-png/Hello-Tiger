-- The emailed link keeps working for its 7 days, so opening it a second time says "you're on the list" and not "that link is old". A newer link still replaces it
create or replace function public.login_interest_confirm(p_hash text) returns boolean language plpgsql security definer set search_path = '' as $$ begin
  update public.interest set first_name = coalesce(next->>'name', first_name), want = coalesce(next->>'want', want), age = coalesce((next->>'age')::smallint, age), device = coalesce(next->>'device', device),
    next = null, confirmed_at = coalesce(confirmed_at, now()) where confirm_hash = p_hash and created_at > now() - interval '7 days'; return found; end $$;
