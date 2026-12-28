# How to build Hello Tiger

A React Native app for iPhone and Android, plus a small website for the home page and admin.

## The app store risk, read this first

- **Apple** names dating among the kinds of app it already has enough of. A new one gets in only if it offers something meaningfully different. Developers report being rejected several times.
- **TestFlight** follows the same rules, so it isn't a way around them.
- **Google** makes new personal accounts run a closed test first: at least 12 testers, for 14 days in a row, before you can ask to go public. Dating apps must also use its Restrict Minor Access setting and fill in the child safety declaration.

You have seven weeks. So:

1. **Build once with Expo. It makes the iPhone app, the Android app and a web app from the same code.**
2. **Launch the web app on February 11 no matter what.** Students open a link and add it to their Home Screen.
3. Put the store apps out if and when they're approved. Treat them as a bonus.

To give Apple its best reason to say yes, lead with what's different: one match day a year, one campus, 20 questions, no swiping, no public profiles, games for two. Send the reviewer a demo account with matches ready.

## Tech stack

| Job | Use | Why |
|---|---|---|
| App | **Expo + React Native**, TypeScript, Expo Router | iPhone, Android and web from one codebase |
| Motion | **Reanimated 4** and Gesture Handler | Runs on the phone's UI thread, so it stays smooth |
| Pictures and shapes | react-native-svg, expo-image | Same art as the designs |
| Data loading | TanStack Query | Caching, retries, instant updates |
| Database, files, live chat | **Supabase**, Canada region | Rules live inside the database |
| Login | **Our own**, `web/lib/login.ts` on Vercel | No Google, no Supabase login (LOGIN.md) |
| Server code | **Supabase Edge Functions** | Email, push, GIFs, song links, calendars |
| Home page and admin | **Next.js** on Vercel, three.js | Admin stays off students' phones |
| Email | Resend | Codes and match day |
| Push | Expo Notifications | iPhone and Android in one |
| Builds | Expo EAS | Makes the store files. No Mac needed |
| Robot check | Cloudflare Turnstile | Sign up and the home page form |
| Errors | Sentry | Personal details removed first |
| Tests | Jest, Maestro, `attack.test.mjs` | |
| GIFs | KLIPY or GIPHY | Tenor's API closed in June 2026 |
| Calls, later | Daily.co | |

Use **Expo SDK 58** now. SDK 59 is in beta until early January. Don't switch before match day.

## Set up

You need: Node.js LTS, Git, Docker, a GitHub account, an Expo account.

```bash
mkdir hello-tiger && cd hello-tiger && git init
npx create-expo-app@latest app
npx create-next-app@latest web --typescript --tailwind --app
npx supabase init

cd app
npx expo install @supabase/supabase-js @react-native-async-storage/async-storage expo-secure-store react-native-url-polyfill react-native-reanimated react-native-worklets react-native-gesture-handler react-native-svg expo-image expo-notifications expo-haptics expo-screen-capture react-native-webview
npx expo install expo-network @shopify/flash-list
npm i zod @tanstack/react-query @tanstack/react-query-persist-client @tanstack/query-async-storage-persister
```

8. Make the GitHub repo **private**. Turn on secret scanning and Dependabot.
9. `cd app && npx expo start`, then open it on your phone.

## Folders

```
app/                    the phone app and web app
  app/                  one file per page (Expo Router)
    (tabs)/             you, matches, home, dates, chat
  src/ui/               Button, TopBar, Bubble, Rings, Toggle
  src/lib/              supabase, PageChange, theme
  assets/game/          the rope game
web/                    home page, privacy, terms, admin
supabase/migrations/    the database
supabase/functions/     server code
match/                  the matching code, tested alone
kit/                    this kit
```

## Prompts for Claude Code

One per session. Test it on your phone and commit before the next.


After match day, in this order:

12. **Chat** with GIFs. 13. **Games**, with the date wheel and rope game. 14. **Half a photo.** 15. **Calendar and events.** 16. **Music.** 17. **Calls.**

### The rope game in the app
`app/game` runs in a WebView that loads local files only. One phone: a thumb each. Two phones: `app/src/lib/together.tsx` opens a private Realtime channel, the first phone runs the game and sends it about five times a second, and the other sends its thumb.

### The date wheel
Use `add_idea()` and `spin_wheel()`. The server picks, so both phones land on the same idea. The wheel animation only shows the answer.

### Half a photo
`start_half()` gives your code, `join_half()` checks theirs. No location needed. The pictures are your own drawings, never someone's photo.

## Timeline

| Dates | Do | Done when |
|---|---|---|
| Dec 26 to Jan 3 | Prompts 1 to 3. Open Apple, Google and Expo accounts. Email dalbrand@dal.ca. Book the legal clinic | Home page takes names. The app opens on your phone |
| Jan 4 to 10 | Prompts 4 and 5. Find 12 or more Android testers | A friend can join and delete their account |
| **Jan 11** | **Start Google's 14-day test.** Send Apple the first TestFlight build | Both are in review |
| Jan 11 to 17 | Prompts 6 to 8 | A practice match run works |
| Jan 18 to 24 | Prompts 9 and 10. Test with 20 to 30 friends | Someone else tried to break in |
| **Jan 24** | **Go or no-go**, using the checklist | Every box ticked |
| Jan 25 to Feb 10 | Sign-ups open. They close at 11:59 PM on the 10th | |
| **Feb 11, 9:00 AM** | You press release | |
| By Apr 12 | Answers and matches deleted | |

This is very tight for one person. If you're behind on January 17, drop crush, photos and store apps. **Never drop safety, admin or the attack test.**

## What changed from your first plan

| First plan | Now | So you must |
|---|---|---|
| Website | React Native app, plus web | Plan for app review |
| Code login only | Password or code | Follow Login and accounts in SECURITY.md |
| No photos | Private photos, blurry first | Update docs 03, 05, 07 and the privacy page |
| No uploads | A selfie, deleted within 24 hours | Say so before they take it |
| Share free times | Free times or everything, one match, ends Sunday | Explain it at the moment of sharing |

## Sources
- Apple's review rules: https://developer.apple.com/app-store/review/guidelines/
- Google's 12 testers rule: https://support.google.com/googleplay/android-developer/answer/14151465
- Google's rule for dating apps: https://support.google.com/googleplay/android-developer/answer/16838200
- Expo versions: https://expo.dev/sdk
- TestFlight: https://developer.apple.com/testflight/
