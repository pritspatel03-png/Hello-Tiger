# Hello Tiger: start here

Everything needed to build the app, checked December 24, 2026.

## Read in this order

| File | What it answers |
|---|---|
| **START-HERE.md** | Where everything is |
| **BUILD.md** | What to build with, setup, the prompts to paste, the timeline |
| **HANDOFF.md** | Every screen, its words and its rules |
| **MOTION.md** | Every animation, with exact timings and code |
| **SECURITY.md** | Threats, vulnerabilities, the launch checklist |
| **INFRA.md** | Servers, domains, email, backups, costs, what to do on match morning |

## See the pages first

- `all-pages.png`: every page on one picture
- `preview/index.html`: open it in a browser. It plays the page changes by itself, and you can tap through all 97 pages
- `game/index.html`: the rope game, 40 levels and endless
- `home-page/index.html`: the 3D campus home page (needs internet)
- `pictures/`: one picture per page

If your browser blocks a page opened straight from the folder, run `npx serve` in the kit folder and open the link it prints.

## Folders

| Folder | What is in it |
|---|---|
| `starter/` | Real code to copy in: database, attack test, phone login storage, page changes, safe link fetcher, automatic checks |
| `screens/` | The source of each design |
| `brand/` | Logo, app icons, favicons, tiger GIFs |

## Decide these four things first

1. **App stores.** Apple often rejects new dating apps. Read "The app store risk" in BUILD.md today, because it changes your plan.
2. **Photos and selfies in February, or later?** Later is safer.
3. **Who helps you?** Admin should never be one person. You need someone to cover reports on match day.
4. **Legal clinic.** Book it now for early January.

## What has been checked, and what hasn't

Checked:
- The database stops all 47 attacks in `starter/attack.test.mjs`.
- All 97 pages open and the tour runs from start to end.
- A robot player finished all 40 rope levels, and ran 400 m on each of 24 random endless courses.
- The React Native starter files pass the type check on Expo SDK 58. The page changes ran in a small Expo app in a browser.

Not checked:
- Nothing here has run on a real iPhone or Android phone yet.
- The database has not run on a real Supabase project. The test uses a copy of Postgres with a stand-in for Supabase login.
- Nobody outside has tried to break in. You need that before sign-ups open.
