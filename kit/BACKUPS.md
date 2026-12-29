# When something is lost or down

Find your problem in the table, then follow that part. Never test any of this on the live project.

| What you see | Go to |
|---|---|
| The app or website doesn't work | A |
| One person, or some rows, were deleted by mistake | B |
| The database or the whole Supabase project is gone | C |
| A key, a computer or a login is lost | D |

`<ref>` is the 20 letters in your Supabase project's address. `<folder>` is where your backups are. It must be outside this repo: the repo is public.

## Before anything happens

- **Twice a day, by itself:** Windows Task Scheduler, "Hello Tiger backup", runs `supabase/backup.ps1 <ref> <folder>` at 9 AM and 9 PM. The computer must be on and you logged in; a missed one runs when it is back. Look in `<folder>/log.txt`. By hand: `node supabase/backup.mjs save <ref> <folder>`. Needs Docker and `npx supabase login` done once. The free plan has no backups of its own, and deleting a project deletes Supabase's backups too.
- **Once:** copy `supabase/backup-key`, `supabase/production-keys.json` and `supabase/signing_keys.json` into your password manager. Without `backup-key` no backup opens. Without `LOGIN_LOCK_KEY` admins' authenticators and students' calendars can't be read.
- **Once a week:** copy `<folder>` to a USB stick or a private cloud folder, over the last copy. Every file in it is locked.
- **Once:** let a free uptime service open `https://<site>/api/health` every 5 minutes and message your phone. It says `ok`, or 503 when the website or the database is down.
- Backups older than 3 days are deleted when a new one is saved, so **notice a mistake within 3 days**. If more than half of the accounts vanish, nothing old is deleted until you look. The privacy page promises 30 days at most, so don't keep copies elsewhere for longer.
- Selfies and data copies are never backed up. Logins aren't either: after a restore everyone logs in again.

## A. Something is down

1. Open `https://<site>/api/health`.
   - **It doesn't open:** the website. Look at vercel-status.com, then Vercel, Deployments. If it broke after a deploy, press the three dots on the last good one, Instant Rollback.
   - **It says `down`:** the database. Look at status.supabase.com, then the Supabase dashboard. If the project says Paused, press Restore: free projects pause after a week without use.
   - **It says `ok`:** open the admin page, "Is it working?", and see what broke. Details are in Vercel, Logs.
2. If the database works but the app must stay closed: admin page, Match run, at the bottom, "Close the app with a message". Everyone sees your words within 5 minutes. Empty it to open again.
3. If the database is down, the app can't read that message. Post on Instagram.

## B. Something was deleted by mistake

1. See what is in the backup and not in the database. This changes nothing:
   `node supabase/backup.mjs missing <ref> <folder>`
2. Put back one person, with their matches, chats and photos:
   `node supabase/backup.mjs missing <ref> <folder> --person=ab123456@dal.ca --yes`
3. Or whole tables: `--tables=public.matches,public.messages --yes`

It only adds rows that aren't there. It never changes a row that is, and if a row would point at something missing it stops and changes nothing. An older backup: `--from=<name of its folder>`. If the newest one has far fewer people than an older one, it was taken after the accident, so the script stops and asks you to choose.

Don't put back someone who deleted themselves. That was their choice.

## C. The database is gone

Allow about an hour, plus the time for a new app.

1. If the project still exists, take a backup of what is left first, into another folder.
2. Supabase, New project, region Canada (Central). Write down its `<new ref>`.
3. `npx supabase db push --remote=<new ref>` makes the empty tables, and `npx supabase config push --remote=<new ref>` the settings. Check both before you say yes.
4. Supabase, Project Settings, JWT Keys: import `LOGIN_SIGNING_KEY`, as LOGIN.md says.
5. `node supabase/backup.mjs restore <new ref> <folder>`. It refuses a project that already has accounts, counts every table, and undoes everything if one row is wrong. If files fail, run it again with `--files-only`.
6. People who deleted themselves after that backup are back, and the list of them was in the lost database. In Gmail, Sent, look for the "delete your account" codes and delete those again. Someone who used their password left no trace, so say it openly in your message to everyone. Two backups a day keep this small.
7. Vercel, Settings, Environment Variables: the new `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. Then Deployments, Redeploy.
8. GitHub, Settings, Secrets and variables, Actions, Variables: the new `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Then build a new app.
9. **Everyone must install the new app.** The old one only knows the old address, and can't be told otherwise.
10. Check: `/api/health` says `ok`, log in, open a match, see a photo, send a message.

What is lost: everything since the last backup.

## D. A key, a computer or a login is lost

| Lost | Do |
|---|---|
| This computer | New clone from GitHub, put the three key files back from your password manager |
| `LOGIN_SIGNING_KEY` | Make a new one, put it in Supabase and Vercel. Everyone's short key renews itself |
| `LOGIN_CODE_KEY` | New one in Vercel. Open codes and old unsubscribe links stop working |
| `LOGIN_LOCK_KEY` | New one in Vercel, then `delete from login.two_step;` in the SQL Editor, and each admin sets up the authenticator again. Students connect their calendar again |
| `CRON_SECRET` | New one in Vercel and in GitHub, the same in both |
| Supabase secret key | Supabase, API Keys, make a new one, put it in Vercel, delete the old one |
| Gmail app password | Make a new one, put it in `SMTP_PASS` in Vercel. Until then nobody can sign up, but passwords still work |
| An admin's phone | Another admin presses "new phone" for them. So have two admins |
| Any key that someone else may have seen | Change it, then SECURITY.md, "If something goes wrong" |

After changing anything in Vercel, press Redeploy.
