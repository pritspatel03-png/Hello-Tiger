# Hello Tiger: security guide

Checked December 24, 2026. This is general information, not legal advice.

You hold who students are attracted to, their faces, their private messages and when they're free. A leak could out someone or help a stalker. That is the real threat, more than a crash.

## The 5 that matter most

| # | Threat | What it looks like here | Stop it with |
|---|---|---|---|
| 1 | **Broken access control** | Someone changes an ID in a request and reads another student's chat | Database rules on every table (`supabase/migrations/20261224000000_init.sql`), tested by `supabase/tests/attack.test.mjs` |
| 2 | **Leaked secret key** | The Supabase secret key ends up in GitHub or the browser. It skips every rule | Server only, never `EXPO_PUBLIC_` or `NEXT_PUBLIC_`, secret scanning on, know how to replace it in 5 minutes |
| 3 | **Your own admin account** | Someone gets your password and sees everyone | Authenticator app, a separate admin login, short sessions, every action logged |
| 4 | **A match who turns bad** | Harassment, stalking, a fake profile, sharing screenshots | Instant block, human review, no live location, public meeting places, calendar shares that run out |
| 5 | **Old packages** | A known hole in a library or a hacked npm package | Update weekly, and the same day for critical fixes |

## Vulnerabilities, one by one

### Login and accounts
- **Guessing the 6-digit code.** Five tries, then the code dies. It lasts 10 minutes and works once.
- **Email bombing.** Someone types a victim's Dal ID again and again. Limit to 3 codes per address per 15 minutes, and add Turnstile. Keep the per-network limit loose, because campus Wi-Fi shares addresses.
- **Finding out who uses the app.** Sign up, log in and reset must give the same words and take about the same time whether or not the account exists. On a dating app, "this email is registered" is itself a leak.
- **Leaked passwords.** Our server checks Have I Been Pwned without sending the password. 10 characters or more.
- **Stolen session.** On phones, the long key sits in the Keychain or Keystore (`app/src/lib/login.ts`). On the website, use HttpOnly, Secure, SameSite=Lax cookies. A password change logs out every other device.
- **Fake Dal emails.** Check the ending on the server, after lowercasing and trimming. Reject `ab123456@dal.ca.evil.com` and plus signs. Dots are allowed (`first.last@dal.ca`), so one person can have two addresses: ban and block both.
- **Banned people coming back.** Ban the Dal ID, not just the account. Keep a keyed hash of banned IDs after deletion, and say so in the privacy page.

### Database (Supabase)
- **A table without rules is public.** The schema turns rules on for every table and takes away all default access first. The test fails if a new table forgets.
- **Views skip the rules** unless made with `security_invoker = true`. Don't use views for private data.
- **`security definer` functions skip the rules.** Each one must check `auth.uid()` itself and set `search_path = ''`.
- **Early peek at matches.** The data exists before February 11. `released_at` is checked in the database, not on the screen.
- **Two taps at once.** Both say yes in the same second and neither sees it. `respond()` locks the row.
- **One slow request.** Rules that run once per row let one student freeze the database. `scale.sql` fixes this and stops any request after 4 seconds. Keep that pattern in every new rule.
- **Floods.** Messages, events, reports and phones have limits in the database (SCALE.md).
- **Realtime.** Use private channels with rules on `realtime.messages`. A public channel lets anyone listen to typing and messages.
- **Storage.** Photos, selfies and voice notes go in private buckets. Links last 60 seconds. File names are random, never the Dal ID.
- **New key names.** Use `sb_publishable_` and `sb_secret_`. Supabase is retiring the old `anon` and `service_role` keys around the end of 2026 or early 2027.

### The phone app
- **Everything in the app can be read.** Anyone can unpack it. `EXPO_PUBLIC_` values are public. No secret key, no hidden admin page, no "secret" switch.
- **The app can be changed.** Someone can skip your screens and call the database directly. So every rule lives in the database, and the app only shows it.
- **Lock screen.** Push says "New message" and nothing else. A roommate must not learn that someone is on a dating app, or with whom.
- **App switcher and screenshots.** Cover the app when it goes to the background. Block screenshots of chats, photos and selfies on Android with `expo-screen-capture`. iPhones can't fully block them, so never promise that they can't be saved.
- **Left on the phone.** Don't save chats or photos unencrypted. Log out clears the login, the cache and the push token.
- **Links that open the app.** Never put a login token in a link. Check where every link leads. Use universal links, because another app can claim `hellotiger://`.
- **WebViews.** The rope game loads from local files, with no access to login. Set `originWhitelist` and block all other pages.
- **Old versions.** People don't update. `app_config.min_version` lets you shut out a broken version.
- **Quick updates (Expo Updates).** Whoever holds your Expo account can change everyone's app. Two-step login, few people, signed updates if your plan has them.
- **Permissions.** Ask for camera, photos or calendar at the moment they're needed, and explain why. Never ask for location or contacts.

### The website, admin and Next.js
- **Middleware is not a lock.** In May 2026 several holes let people walk past checks that lived only in middleware. Check the user inside every page, route handler and server action, and again in the database.
- **Stay current.** A December 2025 flaw let strangers run code on servers with no login. More fixes came during 2026. Install the newest patch of your Next.js line. In early December 2026 that meant at least 16.4.6 or 15.5.29.
- **Server actions are public web addresses.** Anyone can call them with anything. Check login, permission and input (Zod) in each one.
- **Sending too much to the browser.** Whatever you pass to a client component can be read, even if you never show it. Pick fields by name. Never pass a whole row.
- **XSS.** Prompts, names, chats and event titles are text, always. Never `dangerouslySetInnerHTML`. Add the content security policy in `web/next.config.ts`.
- **Someone else's page from the cache.** Every logged-in response is `private, no-store`.
- **Fake buttons (clickjacking).** `frame-ancestors 'none'`.

### Links, calendars and files
- **SSRF: making your server fetch secret addresses.** Calendar links, event links and song links are the risky spots. For Spotify and GIFs, allow only their exact hosts. For calendar links use `web/lib/safe-fetch.ts`: https only, no private addresses, no redirects, 1 MB, 5 seconds.
- **Calendar bombs.** An event that repeats forever can freeze the parser. Read 14 days ahead and 500 events, then stop.
- **Photos.** Accept JPEG, PNG and WebP by looking at the bytes, not the name. Re-save every image: that removes GPS location and hidden code. 8 MB limit. Never SVG from users.
- **Blurry photos.** The server sends a small blurred copy. If the real photo is on the phone with CSS blur on top, anyone can remove it.
- **Google and Outlook tokens.** Ask for free/busy only. Encrypt the tokens. Delete them when someone disconnects.
- **Spreadsheet export.** A name starting with `=` can run as a formula. Put `'` in front.

### Features people could misuse
- **Secret crush.** Dal IDs are short enough to guess, so a plain hash can be reversed. Use HMAC with a secret key kept outside the database. Three crushes at most, no changing them back and forth, and never email the person added.
- **Calendar as a tracking tool.** Shared times end on Sunday, on block and on pass. "Free times" never includes a reason. Tell people exactly what is shared.
- **Quiz answers.** Say why two people matched in general words. "You both want something real" is fine. Never show the other person's answer to a sensitive question.
- **Selfie check.** A person compares, no face recognition. Deleted on decision or after 24 hours. Selfies and photos never go to an AI service. Our own small model (`web/lib/photo.ts`) looks at profile photos for nudity on our own server; when it isn’t sure, or breaks, a person decides.
- **Unwanted pictures.** Chat has no photo upload. Keep it that way.
- **Date wheel.** Ideas are text people type, so they can be rude. They go through the same report button as messages, 18 letters at most. The server spins, so nobody can fake a result.
- **Half a photo.** Codes last 10 minutes and lock after 5 wrong tries. It never uses location. The picture is a drawing, so no real photo changes hands. Remind people to meet somewhere public.
- **Rope record board.** Team names only, never real names. Both people must agree, and a person approves each name. Scores are easy to fake: send the course number and the thumb moves with the score, replay the top 20 on the server, and remove what doesn't match.
- **GIF search.** Strictest rating, through your server so the key and student addresses stay private.
- **Under 18.** If you learn someone is under 18, close the account the same day.

### You and your tools
- **Reading chats.** You can only see messages someone attached to a report. Build it so there is no page to browse chats.
- **Logs.** Never log emails, codes, messages or tokens. Scrub Sentry before it sends.
- **AI coding tools.** Never paste real student data or keys into Claude Code or any chat. Use made-up data. Read every database change before you run it.
- **Backups.** Deleted people stay in backups until they expire. Say how long in the privacy page. Practise restoring once before launch.
- **Match morning.** Everyone arrives at 9:00. Load test with 2,000 pretend users (SCALE.md). Pages that don't change come from the cache. Send emails in batches.

## OWASP Top 10 (2025), mapped

| OWASP | Where it bites here |
|---|---|
| A01 Broken access control (includes SSRF) | Chats, matches, calendar, admin |
| A02 Security misconfiguration | Public buckets, missing rules, open test sites |
| A03 Software supply chain failures | npm packages, GitHub Actions |
| A04 Cryptographic failures | Crush hashes, calendar tokens |
| A05 Injection | XSS in prompts and chat, spreadsheet export |
| A06 Insecure design | Stalking through features, crush guessing |
| A07 Authentication failures | Codes, resets, admin login |
| A08 Software or data integrity failures | Unsigned webhooks |
| A09 Logging and alerting failures | Nobody notices an attack on match night |
| A10 Mishandling of exceptional conditions | An error that lets people in, or shows internals. Always fail closed |

## What the stores require

- **Both:** filter bad content, report, block, a way to contact you, and delete my account inside the app. Google also wants a web page where people can ask for deletion.
- **Google:** the Restrict Minor Access setting for dating apps, the child safety declaration, and public child safety rules on your site.
- **Apple:** honest age rating, and a demo account for the reviewer.
- **The 18+ tick is weak by itself.** A Dal email helps, but some first-years are 17. The selfie check, or asking for a birth date and refusing under 18, makes it stronger.

## Before sign-ups open: pass or don't launch

- [ ] `node attack.test.mjs` says "All attacks stopped"
- [ ] The same attacks tried by hand on the real site, with two test accounts, by someone who didn't build it
- [ ] Supabase Security Advisor shows no errors
- [ ] Search the built site and the unpacked app for `sb_secret_`: nothing found
- [ ] Tested on a real iPhone and a real, older Android phone
- [ ] Lock screen alerts show no names
- [ ] Log out leaves nothing readable on the phone
- [ ] `npm audit --omit=dev` has nothing high or critical
- [ ] Two-step login on: admin, GitHub, Vercel, Supabase, Expo, Apple, Google, Resend, domain, your email
- [ ] Preview sites need a login and use fake data
- [ ] securityheaders.com grade A
- [ ] Delete my account really deletes: rows, photos, voice notes, tokens
- [ ] Restore from backup practised once
- [ ] Load test passed on the test project, with 10 attackers too
- [ ] `login.test.mjs` says all checks passed
- [ ] Supabase's own login is OFF: Authentication, Sign In / Providers, disable email and new sign-ups
- [ ] Someone who didn't build it has read `web/lib/login.ts` and `login.sql` line by line
- [ ] Privacy page and both store privacy forms match what the app now does: photos, selfies, chat, calendar, music
- [ ] Legal clinic has read the privacy page and the terms

## If something goes wrong

1. **Stop it.** Turn on the "closed for repairs" page. Replace the leaked key. Log everyone out.
2. **Save the evidence.** Export logs before changing anything. Write down times.
3. **Work out who.** Which students, and what was seen.
4. **Tell people.** Canadian privacy law can require telling the Privacy Commissioner and the people affected when there's a real risk of significant harm. Dating data very likely counts. Call the legal clinic the same day.
5. **If anyone is in danger**, safety comes before the app: 911, then Dal Security.
6. **Fix, test, write it up**, then reopen.

Put this in `public/.well-known/security.txt` so someone who finds a hole can tell you kindly:
```
Contact: mailto:[SECURITY EMAIL]
Expires: 2027-06-30T00:00:00Z
Preferred-Languages: en
```

## Sources
- Next.js May 2026 release: https://vercel.com/changelog/next-js-may-2026-security-release
- Next.js flaws and versions, December 2026: https://octicode.com/insights/react-nextjs-vulnerabilities-2026-are-you-patched/
- Supabase keys: https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys
- Apple review rules: https://developer.apple.com/app-store/review/guidelines/
- Google and dating apps: https://support.google.com/googleplay/android-developer/answer/16838200
- Google child safety rules: https://support.google.com/googleplay/android-developer/answer/14747720
- OWASP Top 10 2025: https://owasp.org/Top10/2025/0x00_2025-Introduction/
