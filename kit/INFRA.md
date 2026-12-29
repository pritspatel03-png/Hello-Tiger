# Infrastructure

## The whole system

```
  iPhone app     Android app     Web app            Home page + admin
      |               |             |                      |
      +-------+-------+-------------+                      |
              |  Expo + React Native                 Next.js on Vercel
              |                                            |
              v                                            v
  +-----------------------------------------------------------------+
  |  Supabase, Canada region                                        |
  |  Login  |  Postgres with row rules  |  Live chat  |  Files      |
  |  Server functions: email, push, GIFs, songs, calendars          |
  +-----------------------------------------------------------------+
        |            |            |             |
     Resend      Expo Push     GIF service   Google and Outlook calendars
```

The app talks only to Supabase. Other services are called from server functions, so their keys never reach a phone.

## Three copies, never mixed

| | Your laptop | Test | Live |
|---|---|---|---|
| Database | `supabase start` | Its own Supabase project | Its own Supabase project |
| App | Expo on your phone | Internal build | Store and web |
| Website | localhost | Vercel preview, behind a login | hellotiger.[your domain] |
| Data | Made up | Made up | Real students |
| Email | Caught locally, never sent | Only to your team | Everyone |

For now the first two columns are one: `node staging.mjs` on your computer, as the free plan has room for only two projects.

Real student data never goes into test. Test keys never work on live.

## Accounts to open

| Account | Owner | Two-step login |
|---|---|---|
| GitHub, Vercel, Supabase, Expo | You | Yes, with an app, not SMS |
| Apple Developer, Google Play | You | Yes |
| Resend, Cloudflare, Sentry | You | Yes |
| Domain | You | Yes, with transfer lock on |

Add one trusted person as a second admin on each. If you lose your phone on match day, someone else must be able to get in.

## Domain and email

Use two addresses: `[domain]` for the site and `mail.[domain]` for sending.

- Add **SPF**, **DKIM** and **DMARC** from Resend. Start DMARC at `p=none`, move to `p=quarantine` after a week of clean reports.
- Test that codes reach a real @dal.ca inbox and not Junk. **Do this in the first week.** If Dal blocks your email, nothing else matters.
- Warm up slowly in January. Don't send 1,500 emails from a brand new domain on match day.
- One provider going down shouldn't lock everyone out. Keep password login working without email.

## Jobs that run by themselves

| Job | When | What |
|---|---|---|
| Delete selfies | Every hour | Decided, or older than 24 hours |
| `login_tidy()` | Every night | Old codes, used keys and ended sessions |
| Delete unconfirmed sign-ups | Every night | Home page form, older than 7 days |
| End calendar shares | Every hour | Past their date |
| Refresh song and event links | Every night | Remove dead ones |
| Delete answers and matches | April 12 | Then email people that it's done |

Use Supabase Cron. Each job writes one line when it finishes. If a job misses its time, you get an email.

**Releasing matches is never on this list.** A person does it.

## Backups

- Twice a day by itself (Windows Task Scheduler), kept for 3 days, and by hand on February 10 and right after the match run. BACKUPS.md says how, and what to do when something is lost or down.
- Practise restoring into an empty project once in January. An untested backup is only a hope.
- Supabase's own backups leave out the files. Ours has photos and voice notes.

## Watch these

| Watch | Worry when |
|---|---|
| Errors in Sentry | Any new one during match day |
| Emails bounced | Over 2% |
| Wrong login codes | 5 times the normal amount |
| Database load | Over 70% for 5 minutes |
| Open reports | Anything urgent older than 1 hour |
| Uptime of site, app and login | Down for 2 minutes |

Send these to your phone. Never put names, emails or messages in an alert.

## Match morning

Everyone arrives at 9:00. Plan for 2,000 people in 30 seconds. SCALE.md has the measurements and the default limits you must raise.

**The week before**
- Check the limits in SCALE.md: email plan, rows per request
- Load test with 2,000 and then 10,000 made-up students against the test project
- Move Supabase to Large for February 10 to 14, at night
- Ask everyone to open the app and log in by February 10
- Freeze the code on February 8. Only safety fixes after that

**February 10**
- 11:59 PM: sign-ups close

**February 11**
- 7:00 AM: practice match run, check the numbers
- 7:30: real match run. Results stay hidden
- 8:00: read 20 random pairs. Check that nobody blocked or under 18 is in there
- 8:30: backup by hand
- 8:55: second person online, both watching
- 9:00: press release. The app shows it straight away
- 9:01 to 9:10: push and email go out in batches of 100
- All day: someone answers reports

**If it breaks**

| Problem | Do |
|---|---|
| App is slow | Show the waiting room to everyone, let people in by groups |
| Emails fail | Push and the app still work. Post on Instagram |
| Wrong matches shown | Set `closed_message` in `app_config`, work out why, say sorry plainly, run again |
| Data leak | SECURITY.md, "If something goes wrong" |

## Sending updates

- **Small fixes:** Expo Updates, in minutes, with no store review. Only for fixes, never to add something the store didn't see.
- **Anything with new native code:** a store build. Allow days, not hours.
- **Force an old app to update:** raise `min_version` in `app_config`.
- Every change goes to test first, then live. `.github/workflows/checks.yml` runs the attack test on every change and stops it if one attack gets through.

## Cost, US dollars

| | January | February | After |
|---|---|---|---|
| Supabase | $25 | about $50 with Large for five days | $25 |
| Vercel | $0 | $0 to $20 | $0 |
| Resend | $0 | $20 | $0 |
| Expo | $0, 30 builds a month | $0 to $19 | $0 |
| Domain | about $1 | about $1 | about $1 |
| **Each month** | **about $26** | **about $71 to $110** | **about $26** |
| Once | Apple $99 a year, Google $25 | | |

Vercel's free plan is for personal, non-commercial use only. Set spending limits on Supabase and Vercel.

## Closing down

After April 12: delete live data, wait until backups expire, then delete the project. Keep the code, the designs and your numbers without names.

## Sources
- Expo prices: https://expo.dev/pricing
- Apple's $99 fee: https://expo.dev/blog/apple-developer-program-explained-free-vs-paid
