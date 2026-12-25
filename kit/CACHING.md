# Lazy loading and caching

Two rules: **load it when it's needed, and don't ask twice for the same thing.** One exception beats both: **private things are never saved on the phone.**

## What is kept, and where

| Thing | Fresh for | In memory | Saved on the phone |
|---|---|---|---|
| Events, app settings | 10 and 5 min | Yes | Yes, up to a day |
| Song names, GIF search | 1 day, 1 hour | Yes | Yes |
| Rope game board | 1 min | Yes | No |
| My profile, my calendar | 5 min | Yes | **No** |
| Matches | 30 sec | Yes | **No** |
| Their profile, their shared week | 5 and 1 min | Yes | **No** |
| Chats | Live | Yes | **No** |
| Photos of people | While the app is open | Yes | **No** |
| GIFs, tiger pictures | Until space is needed | Yes | Yes |
| Devices, date wheel | Always asks | No | No |

Logging out clears all of it. The numbers are in `FRESH` in `starter/mobile/cache.tsx`.

## What loads late

| Where | How |
|---|---|
| Rope game, date wheel, half a photo, drawing, call, GIF picker, crop photo | `lazyPage(() => import(...))` |
| Chat | Last 50 first, 50 more when you scroll up. Only messages near the screen are drawn |
| Next page | `warm()` when a finger goes **down**, so it's often ready when it lifts |
| Heavy drawing on a page | `<AfterMove>` waits for the page change to finish |
| Photos | A blur straight away, then the 400 px file in lists or the 1080 px file full screen |
| GIFs | Still picture until they are on screen |
| 3D campus | After the words, picture and form. On data saver, only when someone taps a building |
| The preview | One page at a time, with the next one ready |

On the web each lazy page is its own download. On phones the whole app is already installed, so there it saves start-up time and memory instead.

In `app.json`: `"plugins": [["expo-router", { "asyncRoutes": { "web": true, "default": false } }]]`

## The mistake to avoid with photos

Private photo links change every time, because they are signed and run out. A normal cache sees a new link and downloads the same photo again. `PrivatePhoto` uses `cacheKey`, so the photo is recognised. Raise `version` when someone changes their photo.

## Servers

- **Home page:** made once, served from Vercel's edge. Pictures in `/campus/` are kept for a year, so give a changed picture a new name.
- **`/api` and `/admin`:** `no-store`. Never cache a page about one person on a server: that is how one student sees another's page.
- **Song names:** save them in the database for 30 days, so Spotify is asked once per song.
- **No Redis.** The database answers in under a millisecond (SCALE.md).

## Measured

| | Before | After |
|---|---|---|
| Home page, first words (with a slow font server) | 0.7 s | 0.2 s |
| Home page 3D code on data saver | Downloaded | Not until a tap |
| Chat of 180 messages | | 34 drawn |
| Events after restarting the app | Asked again | From the phone |
| 10 requests with an old key | | 1 new key asked for |

The app part ran in an Expo web build in desktop Chrome with the real login server. No real phone yet, and live chat was stood in for by a test.

## Prompts for Claude Code

1. "Read kit/CACHING.md. Put CacheProvider in the root layout. Move every data load to useQuery with a key from FRESH. Show pickState for loading, empty, error and offline."
2. "Make the pages in 'What loads late' lazy with lazyPage, each with a skeleton and a try again. Add warm() on press down for match cards, chat rows and tabs."
3. "Prove nothing private is saved: log in, open every page, then list everything in AsyncStorage and the image cache. Log out and list it again."
