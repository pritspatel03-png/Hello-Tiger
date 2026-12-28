# Speed, scale and limits

Hello Tiger is for Dalhousie students only, so there is a ceiling: about 18,000 to 21,000 people, depending on who counts. That is small for Postgres. The danger isn't too many users. It's **everyone arriving at 9:00 on February 11**, **one slow request**, and **limits you didn't know were switched on**.

## The four files

| Run | File | What it does |
|---|---|---|
| 1st | `supabase/migrations/20261224000000_init.sql` | Tables and who may see what |
| 2nd | `supabase/migrations/20261224000004_scale.sql` | Indexes, faster rules, size limits, flood limits, time limits |
| 3rd | `supabase/migrations/20261224000005_login.sql` | Our own accounts, codes and sessions (LOGIN.md) |
| 4th | `supabase/migrations/20261224000006_realtime.sql` | Live chat. Supabase only |

## What was measured

A real Postgres 19 filled with 20,000 made-up students, 40,000 matches and 2 million messages. Every request ran as a logged-in student, with all the privacy rules on.

| One request | schema.sql only | with scale.sql |
|---|---|---|
| Open a chat | 8.8 ms | 0.6 ms |
| My busy week | 33 ms | 0.4 ms |
| Delete an account | 170 ms | 11 ms |
| Someone asks for **every** message | **34,608 ms** | **0.5 ms** |
| Someone asks for every profile | 720 ms | 0.6 ms |
| Release 40,000 matches | 1.2 s | 0.9 s |

Match morning, through PostgREST (the same web API Supabase uses):

| Test, with scale.sql | Calls | Half were under | 99% were under | Errors |
|---|---|---|---|---|
| 2,000 students in 30 seconds | 14,448 | 2 to 3 ms | 28 ms | 0 |
| The same, with 10 attackers | 14,316 | 2 to 3 ms | 12 ms | 0 |
| **10,000 students in 60 seconds** | 71,884 | about 0.65 s | 1.14 s | 0 |

Without `scale.sql`, the same 10 attackers pushed a normal tap from 3 ms to about 800 ms, and some waited 3.5 seconds.

**Read these fairly.** Database, web API and pretend students shared one small 2-core machine, with no internet delay. Real phones add 50 to 200 ms. The 10,000 test hit that machine's limit, and people waited about a second instead of getting errors. Live chat, login, email and push were **not** in this test. Run it again on your own test project.

## Why it was slow, and the rule to keep

The old chat rule asked "may this person see this row?" for every message in the table. No private message ever leaked, but the asking took 34 seconds. Now the database works out "which chats am I in?" **once**, then uses the index to jump there.

```sql
-- slow: runs once per row
using (private.can_talk(match_id))
-- fast: runs once per request, and can use an index
using (match_id = any (array(select private.my_chats())))
```

The old and new rules were compared for 300 students, including blocked, suspended, ended and unreleased matches. Everyone saw exactly the same rows.

## Indexes

- Every column that points to a person or a match has one. Without it, deleting one account reads whole tables.
- Chat uses `(match_id, id desc)`. Load older messages with "id smaller than the last one", never page numbers.
- Some cover only the rows that matter, such as events that are approved.
- More isn't better: each index slows down writing. After two weeks, look at Supabase's Index Advisor and remove unused ones.

## Limits in the database

| Thing | Limit |
|---|---|
| Messages | 20 in 10 seconds per person |
| Busy times | 200 per person |
| Events waiting for approval | 5 per person |
| Reports | 20 a day per person |
| Phones for push | The 5 newest |
| Every text field | Has a maximum length |
| Any request | Stopped after 4 seconds, or 2 when logged out |

When the app gets "slow down", keep the text in the box and say "One second, you're typing fast."

## Limits that are switched on by default: change these

These can break launch day even with a perfect database. Supabase's own login limits (30 emails an hour, 30 sign-ins per address) no longer apply, because login is ours. Ours allows 3 codes per person in 15 minutes and 600 login requests per address in 10 minutes, set in `login.sql` and `login.ts`.

| Where | Default | Do this |
|---|---|---|
| **Resend free plan** | 100 emails a day | Pay for Pro ($20) before sign-ups open. Resend also takes 10 requests a second, so send in batches of 100 |
| **Expo push** | 600 a second, 100 per request | Batches of 100, five batches a second at most. 20,000 takes about 40 seconds |
| **Supabase free plan** | 200 phones connected live | Be on Pro. Supabase's page now lists 10,000 for Pro, but some of its other pages still say 500 with the spend cap on. **Check the number in your own dashboard** |
| **Rows per request** | 1,000 | API settings. Set it to 200. No screen needs more |

## In the app

- **Log people in before match day.** Ask everyone to open the app on February 10. Then 9:00 needs no codes and no email.
- **Never ask again on a timer.** The countdown runs on the phone. At 0:00 wait a random 0 to 5 seconds, then load once. If it fails, wait 2, 4, 8 seconds.
- **One live channel per phone,** not one per chat. `app/src/lib/chat.ts` does this, and closes it when the app goes to the background.
- **Typing dots:** send at most once every 3 seconds.
- **Keep what you loaded.** `app/src/lib/cache.tsx`, explained in CACHING.md.
- **Pictures:** save a 400 px and a 1080 px WebP. Use `expo-image`, which keeps them on the phone.
- **Long lists:** use FlashList for chat.
- **Slow jobs go to the background:** matching, emails, push. Never while someone waits.
- **Home page:** all static on Vercel. Load the 3D campus after the words and the form.

## Which size to pay for

| When | Supabase size | About |
|---|---|---|
| Building | Micro | Included in Pro's $25 |
| Sign-ups open | Small | $15 a month |
| **February 10 to 14** | **Large**: 8 GB, its own 2 cores | About $18 for five days |
| After | Back to Small or Micro | |

Change size at night. It restarts the database for a few minutes. Don't change it on match day.

## What you don't need

No Redis, Kubernetes, microservices, sharding or read replicas. Each one is another thing to break and secure, and the numbers above don't call for them.

Look again only if one of these happens for a week: database over 60% busy, a normal request over 200 ms, or more than 50 million messages. If you open to other universities, add a `campus` column to `profiles` and `matches` first.

## Run the load test yourself

On the **test** project only. It needs the test project's JWT secret, so never use the live one.

1. Run the first three SQL files.
2. `psql "<test connection string>" -f supabase/tests/load/seed.sql` (about a minute here, longer over the internet).
3. `API_URL=https://xxx.supabase.co/rest/v1 API_KEY=<publishable key> JWT_SECRET=<test secret> STUDENTS=2000 SPREAD=30 node supabase/tests/load/match-morning.mjs`
4. Again with `STUDENTS=10000 SPREAD=60`, then with `ATTACKERS=10`.

Pass: no errors, and 95% under 500 ms for 2,000 students. If your project has no shared JWT secret, add an HS256 key under JWT signing keys, on the test project only.

## Prompts for Claude Code

1. "Read kit/SCALE.md. Make four migrations from schema.sql, scale.sql, login.sql and realtime.sql. Run the attack test. Then show me EXPLAIN ANALYZE for the 10 queries the app uses most, as a normal student."
2. "Build chat with app/src/lib/chat.ts, TanStack Query and FlashList. Show my message straight away, mark it failed if it doesn't send, and never show it twice when the live copy arrives."
3. "Check every query in app/ and web/: named columns, a limit, an index that fits, no request inside a loop, no polling. List what breaks these rules, then fix it."

## Sources, checked December 24, 2026

- [Supabase live limits](https://supabase.com/docs/guides/realtime/limits), [sizes and prices](https://supabase.com/docs/guides/platform/compute-and-disk), [fast row rules](https://supabase.com/docs/guides/database/postgres/row-level-security-performance)
- [Expo push limits](https://docs.expo.dev/push-notifications/faq/), [Resend prices](https://resend.com/pricing.md), [Resend limits](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- Student numbers: [Times Higher Education](https://www.timeshighereducation.com/node/698) 17,682, [AASHE](https://reports.aashe.org/institutions/dalhousie-university-ns/report/2025-02-05/PRE/institutional-characteristics/PRE-5) 21,015
