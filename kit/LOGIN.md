# Our own login

Accounts, passwords, codes, sessions and the admin authenticator are all ours. No Google, no Apple, no Supabase login. Supabase stays as the database, files and live chat, and trusts keys that **we** sign.

**The honest trade-off:** nobody else fixes a hole in this code. If login breaks, it's on you. So don't rewrite it, run the test after every change, and have someone who didn't build it read it before launch.

## How it works

```
app  --email + password or code-->  our server (web/api/login)  --->  login tables
app  <--short key (15 min) + long key (60 days)--
app  --short key-->  Supabase: "who is this?"  the privacy rules answer
```

- **Short key:** proves who you are for 15 minutes. Only in memory.
- **Long key:** gets a new short key, and works once. Keychain or Keystore on phones, a locked cookie on the web.

## Files

| File | Where it goes |
|---|---|
| `supabase/migrations/20261224000005_login.sql` | Third migration |
| `web/lib/login.ts` | `web/lib/login.ts` |
| `web/app/api/login/[action]/route.ts` | `web/app/api/login/[action]/route.ts` |
| `app/src/lib/login.ts`, `supabase.ts` | `app/src/lib/` |
| `supabase/tests/login.test.mjs` | Stays in the kit |

## Set up

1. `npx supabase gen signing-key --algorithm ES256`. Keep the whole answer secret. Make one for test and another for live.
2. Supabase, Settings, JWT Keys: create a standby key, choose to import an existing private key, paste it, then rotate so it is the current one.
3. Put the same key in Vercel as `LOGIN_SIGNING_KEY`. Fill in the others from `.env.example`.
4. **Turn Supabase's own login off.** Authentication, Sign In / Providers: disable email and new sign-ups. Otherwise strangers can make accounts behind your back.
5. Put the web app on the same address as the site, for example `/app`. The cookie only works there.
6. Make yourself an admin with SQL, then scan the authenticator link **straight away**. The first phone to scan it wins.

Menu names in Supabase can change. If photos fail with "Key for the ES256 algorithm", that is a problem others reported with Supabase Storage and self-made keys: test one private photo in week one.

## What each screen calls

| Screen | In the app |
|---|---|
| Sign up, then code | `login.signUp`, `login.signUpCode` |
| Log in | `login.withPassword` |
| Log in with a code | `login.sendCode`, `login.withCode` |
| Forgot, code, new password | `login.forgot`, `login.forgotCode`, `login.newPassword` |
| Devices | `login.devices`, `login.endDevice` |
| Log out, everywhere | `logOut()`, `logOut(true)` from `cache.tsx` |
| Delete account | `login.deleteAccount({ password })` or `({ code })` |
| Admin number | `two-step-start`, `two-step` on the server |

Show the message the server sends. It is already written for students and gives nothing away.

## What it stops, all tested

| Attack | What happens |
|---|---|
| Guessing a code | Five tries, then it's dead. 60 guesses at the same moment still get five |
| Guessing a password | Five tries, then a 15-minute pause. A code still works, so nobody can lock you out |
| "Does she have an account?" | Same words, and the same time to the eye: 286 and 290 ms |
| Signing up with someone else's email | Their password doesn't change, and they get told |
| Flooding an inbox | 3 codes in 15 minutes, 20 a day |
| A stolen long key | The moment an old one is used again, the session ends for both |
| Stolen database | Passwords use scrypt with 64 MB per guess. Codes, keys and the admin secret are useless without the server's keys |
| Another website using your cookie | Refused |
| A changed key, or one with no signature | Refused by us and by the database |
| Reusing an authenticator number | Refused |

## Know these limits

- Logging out a device stops new keys at once, but a short key it already has works for up to 15 minutes. A **banned** person is cut off immediately, because the database checks that every time.
- If Have I Been Pwned is down, leaked passwords get through for that moment.
- If your email service is down, nobody can sign up or reset. Password login still works.
- Changing `LOGIN_CODE_KEY` kills open codes. Changing `LOGIN_LOCK_KEY` means admins must set up again. A new signing key needs the old one kept in Supabase for 15 minutes.

## Run the test

On your laptop, with an **empty local** database (`npx supabase start`). It deletes accounts.

```
DB_URL=http://127.0.0.1:54321/rest/v1 DB_KEY=<local secret key> PUBLIC_KEY=<local publishable key> \
SIGNING_KEY='<the local ES256 key>' PSQL="psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -qAt" \
node --experimental-transform-types login.test.mjs
```

For local work, put the key in a file and set `signing_keys_path` under `[auth]` in `supabase/config.toml`. The file must be in `.gitignore`.

## Sources, checked December 24, 2026

- Self-made keys: https://supabase.com/docs/guides/auth/jwts and https://supabase.com/docs/guides/auth/signing-keys
- Password storage: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- The Storage report: https://www.answeroverflow.com/m/1400157337980895242
