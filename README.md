# Hello Tiger

| Folder | What it is |
|---|---|
| `app/` | Expo app: Android, iPhone and web |
| `web/` | Home page, admin, legal pages, matcher |
| `supabase/` | Database, login rules, tests |
| `kit/` | Original designs and docs |

## Run it on this computer

Needs Node 24 and Docker. If npm says `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, set `NODE_OPTIONS=--use-system-ca`.

```bash
npx supabase start          # database, login, files. Test emails show at http://127.0.0.1:54324
cd web && npm install && npm run dev
cd app && npm install && npx expo start
```

Copy `.env.example` to `web/.env.local` and `app/.env`, and fill in from `npx supabase status`.

**Login keys:** `npx supabase gen signing-key --algorithm ES256` makes `supabase/signing_keys.json` (never in git). The same key goes in `LOGIN_SIGNING_KEY`. Emails with codes show in the terminal of `npm run dev`.

## Staging and live

Staging is this computer: `node staging.mjs`, then open http://localhost:3100 and http://localhost:3100/admin. Made-up people only (`node supabase/tests/seed-full.mjs`), no emails sent, and it stops if a settings file points at the live database.

Live is the Supabase project: real students only. Never run seeds or tests there. Try every database change on staging before `npx supabase db push`.

## Tests

```bash
cd supabase/tests && npm install && npm test   # attack test, no Docker needed
bash login.sh                                  # login and sign-up form tests, on a throwaway copy of the local database
node lists.test.mjs                            # lists ask no more for 50 rows than for 5, needs supabase start
node live.test.mjs                             # whole journey, needs supabase start and no matches in the local database
node seed-match.mjs                            # two made-up students who matched, to click through the app
node seed-full.mjs                             # 26 made-up students with drawn photos, for every screen. Add "before" to practise the match run
cd web && npm test                             # matcher on 1,500 made-up students
cd app && npm test                             # which page shows when loading, empty or broken
npm run lint                                   # in app/ and in web/
```

## Go live (free tiers)

1. Supabase project in Canada (Central). `npx supabase link`, `npx supabase db push`, `npx supabase config push`. Import `LOGIN_SIGNING_KEY` in Settings, JWT Keys. Supabase's own sign-up stays off: login is ours.
2. Vercel: root folder `web/`, values from `web/.env.example`.
3. GitHub secrets `SITE_URL` and `CRON_SECRET`, so the hourly clean-up runs.
4. First admin: join in the app, then in the SQL editor `insert into public.admins select id from login.accounts where email = 'ab123456@dal.ca';`. Log in at `/admin` and scan the two-step code.
5. App: `cd app && npx eas-cli build -p android --profile preview` gives an APK. The five `EXPO_PUBLIC_` values live in EAS.

## Keys

| Key | Without it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Nothing is saved: no form, no login |
| `LOGIN_SIGNING_KEY`, `LOGIN_CODE_KEY`, `LOGIN_LOCK_KEY` | No login |
| `SMTP_USER`, `SMTP_PASS` | No codes by email, so nobody can join. Gmail needs an app password. `SMTP_HOST` only for another provider |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Robot check fails closed |
| `CRON_SECRET` | No clean-up, calendar refresh or alerts |
| `EXPO_ACCESS_TOKEN` | Alerts still go out, but anyone with a phone's token could send one |
| `KLIPY_KEY` | No GIF search. The eight tigers work |
| `GOOGLE_CLIENT_ID` and secret, `MICROSOFT_CLIENT_ID` and secret | Those two calendars stay off. Calendar links and files work |
| `DAILY_KEY` | No calls |
| `EXPO_PUBLIC_SENTRY_DSN` | No crash reports |

## Free tier limits that matter

- **Supabase:** 500 MB database, 1 GB files, pauses after a week with no traffic, no daily backups. Three photos each for 1,500 people is close to 1 GB.
- **Gmail:** about 500 emails a day, and every sent email, codes too, stays in the Sent folder. A busy sign-up day or match day can hit the limit, and people then get no email.
- **Vercel Hobby:** non-commercial use only.
- **Daily:** free minutes each month, but it asks for a card.

## Different from the pictures, on purpose

- Nobody messages your friend if you miss a check-in. It stays on your phone, and the screen says so.
- Names never show on the lock screen, so there is no switch for it.
- Prompts move with an up button, not by dragging. The free-time grid has three parts a day, as the database does.
- The rope game has no record board yet: scores come from the phone, so they could be faked. The kit plans it for March.

After changing `app/game` or `kit/brand/gifs`, run `node scripts/art.mjs` in `app/`.

Before launch: fill in `[SUPPORT EMAIL]` and `[SECURITY EMAIL]`, confirm the Dal Security number in `app/src/lib/quiz.ts`, and have someone legal read the privacy and house rules pages. They are drafts.
