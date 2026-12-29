-- Some Dal addresses are first.last@dal.ca and not ab123456@dal.ca. Dots, dashes and underscores between letters and numbers are fine, 40 at most.
-- Still no plus signs: ab123456+1@dal.ca lands in the same inbox, and would give one person many accounts
alter table login.accounts drop constraint accounts_email_check, add constraint accounts_email_check check (email ~ '^(?=[^@]{2,40}@)[a-z0-9]+([._-][a-z0-9]+)*@dal\.ca$');
alter table public.interest drop constraint interest_email_check, add constraint interest_email_check check (email ~ '^(?=[^@]{2,40}@)[a-z0-9]+([._-][a-z0-9]+)*@dal\.ca$');
CREATE OR REPLACE FUNCTION public.add_crush(email text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); e text := lower(trim(email)); n integer; begin
  if not private.is_active(me) or not private.crushes_open() or e !~ '^(?=[^@]{2,40}@)[a-z0-9]+([._-][a-z0-9]+)*@dal\.ca$' or e = (select a.email from login.accounts a where a.id = me) then raise exception 'not available'; end if;
  perform 1 from public.profiles where id = me for update;
  select count(*) into n from public.crushes where from_user = me;
  if n >= 3 then raise exception 'You have used all three'; end if;
  insert into public.crushes (from_user, target_hash, hint) values (me, private.email_hash(e), private.hint(e)) on conflict do nothing;
  return (select count(*) from public.crushes where from_user = me);
end $function$;
CREATE OR REPLACE FUNCTION public.block_email(email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); e text := lower(trim(email)); begin
  if not private.is_active(me) or e !~ '^(?=[^@]{2,40}@)[a-z0-9]+([._-][a-z0-9]+)*@dal\.ca$' or e = (select a.email from login.accounts a where a.id = me) then raise exception 'not available'; end if;
  perform 1 from public.profiles where id = me for update;
  if (select count(*) from public.early_blocks where blocker = me) >= 50 then raise exception 'not available'; end if;
  insert into public.early_blocks (blocker, target_hash, hint) values (me, private.email_hash(e), private.hint(e)) on conflict do nothing; end $function$;
