# Hello Tiger

Valentine's matching for Dalhousie students, 18+. Match day: Thursday, February 11, 2027, 9:00 AM Halifax time.

`app/` is Expo and React Native. `web/` is Next.js for the home page and admin. The database is Supabase (`supabase/migrations/`). The matcher is `web/lib/match.ts`; quiz ids must match `app/src/lib/quiz.ts`. Login is our own (`web/lib/login.ts`), never Supabase Auth, Google or Apple.

Read `kit/HANDOFF.md` for screens, `kit/MOTION.md` for anything that moves, `kit/BUILD.md` for the plan, `kit/INFRA.md` for servers, `kit/SCALE.md` before adding a table or a query, and `kit/SECURITY.md` before touching login, data or files.

## Always
- Put every rule in the database. Assume the app has been tampered with.
- In `web/`, check the user in every page, route and server action. Middleware is only for redirects.
- Name every column you select. Never fetch a whole row and hide parts of it.
- Animate with Reanimated, only transform and opacity. Respect Reduce Motion.
- Use `usePageChange()` or the navigator for moving between pages, as MOTION.md says.
- Check all input with Zod on the server.
- New table: row level security, no default grants, an index on every column that points elsewhere, a maximum length on every text, and a new case in `supabase/tests/attack.test.mjs`.
- Errors say something plain to the student and give details only to Sentry, without personal data.
- Row rules work out the allowed ids once: `match_id = any (array(select private.my_chats()))`. Never call a function on each row.
- Every list has a limit. Older items load by "id smaller than", never page numbers.
- Login: only through `src/lib/login.ts` in the app and `web/lib/login.ts` on the server. Read `kit/LOGIN.md` first. Change one line there, run `supabase/tests/login.test.mjs`.
- Data loads through TanStack Query with a key from `FRESH` in `cache.tsx`. Heavy pages use `lazyPage`. Read `kit/CACHING.md`.
- If a check fails or throws, the answer is no.
- A page that loads data uses `pickState` from `src/empty`. Never leave a page blank, and never show "empty" for an error.

## Never
- Call `supabase.auth`. It is switched off.
- Save matches, people, chats, calendars or photos on the phone.
- Put a secret in code, in a log, or in a variable starting with EXPO_PUBLIC_ or NEXT_PUBLIC_.
- Use the secret key where the user's own login would do.
- Show a name, photo or message on the lock screen.
- Ask for location or contacts.
- Use dangerouslySetInnerHTML, eval, or fetch an address a user typed without `safe-fetch`.
- Show whether an email has an account, or that someone said no.
- Release matches from a timer. A person presses the button.
- Add public profiles, search, live location, or filters for race, religion or disability.
- Invent users, numbers or reviews.
- Use the Dalhousie, Dal Tigers or DSU logos. Keep the disclaimer on the home page and in every email.
- Use real student data in tests.

## Done means
Types, lint and tests pass, the attack test passes, and the screen matches its picture in `kit/pictures` at 390 x 844.
