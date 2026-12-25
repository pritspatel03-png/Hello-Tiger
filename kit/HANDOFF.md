# Hello Tiger: build notes for Claude Code

Design canvas: https://claude.ai/artifact/RcgPLEVRMsD4ssy1BHsp2A (page "Full app")
`screens/` has the source of every design. `pictures/` has a PNG of each, 390 x 844 for phones, 1280 wide for admin.

## How to use this
1. Read this file, then `screens/StyleGuide.dc.html`.
2. Build one screen at a time, in the order below. Open its picture and its source, copy the exact sizes, colours and words.
3. Turn repeated parts into components: Button, IconButton, TopBar, TabBar, Row, OptionButton, Toggle, Rings, GlowTile, PhotoBlur.
4. After each screen, take a 390 x 844 screenshot and compare it with the picture before moving on.
5. In the design files, `{{name}}` is a value, `<sc-for>` is a loop and `<sc-if>` is a condition. The small script at the bottom shows how the screen behaves. The sample data in it is not real.

## Stack
Expo and React Native for the app, Next.js for the home page and admin, Supabase behind both. See BUILD.md. The designs are HTML: keep the sizes, colours and words, and write them as React Native parts.

## Tokens
night #14110a, card #1f190f, raised #2a2114, line #453619, cream #fff3d6, sand #cdb98e, gold #ffc233, amber #ffb03a, pine #1f5c4d, ember #e4572e, dark text on gold #241a05
Titles: Anton, uppercase, line height 1.08. Everything else: Inter 400 to 800. Smallest text 14px in rows, 12px in the tab bar.
Corners: 15 icon button, 18 button, 26 card, 36 big block. Tap targets at least 44px.

## Rules that must be true in the code
- 18+ and an active @dal.ca email. The server checks the email ending. Code: 6 digits, 10 minutes.
- Sign up: Dal email, password, then a code to prove the email. Log in: password, or a code by email. Use our own login in `starter/login` for all of it (LOGIN.md). Never write another way to store a password.
- Passwords: 10 characters or more, checked against known leaked passwords. No forced symbols.
- Forgot password: always show the same message, whether or not the account exists. Code works once, for 10 minutes. A new password logs out every other device.
- Five wrong passwords pauses password login for 15 minutes. Email code login still works, so nobody can lock someone else out.
- Verify: Dal email, 18+ tick, and a selfie with a random pose. A person on the team compares it in admin. No face recognition software. Selfies sit in their own private bucket and are deleted on decision, or after 24 hours by a scheduled job. Never collect DalCards, passports or licences.
- Only verified people go into the match run.
- Login limits: tight per email, loose per IP, because campus Wi-Fi shares one address. Add Turnstile.
- Nobody can search or browse people. You only ever see your own matches, at most three.
- Photos live in a private bucket. Matches get short signed links. Before all three prompts are read, the server sends a small blurred copy, never the real photo with CSS blur on top.
- Remove location data from photos on upload. Every photo can be reported, replaced and deleted.
- Answers, email, free times and crushes are never sent to another person's phone, not even hidden in the response.
- Crushes: store a keyed hash. Tell people only when it is mutual. Never email the person who was added.
- Passing is silent. Blocking is silent and instant, both ways.
- Chat opens only after both say yes. Report and block are reachable from every chat, call and profile.
- Calls start only when both accept. Never recorded. Video starts blurred.
- Game answers stay on the server until both have played. Every question can be skipped.
- Drawings in Bad art can be reported like any message.
- Match release is done by hand in admin, never by a timer. The waiting room opens when admin presses release.
- Row level security on every table, with tests that try to read someone else's data.
- Never ask for an Instagram password. No fake people or numbers. No Dal logo. Keep the disclaimer on Welcome and in every email footer.

## Changed from the original kit
- Photos: doc 05 says "Never: photos". The design now has private, blurry-first photos. Update docs 03, 05 and 07 and the privacy page before launch.
- Selfie check and passwords are new. The kit had code login only and no uploads. Update docs 03, 05 and 07.
- Voice notes on prompts are new. They need storage, a 10 second limit, reporting and deletion.

## Still to fill in
Dal Security phone number, society names, real events, the web address, the support email.

## Home page
`home-page/` is a working page: open `index.html`. **It only asks "are you interested?". Accounts are made in the app, never on the website.**

`campus.js` is the 3D scene (three.js 0.180.0), modelled from photos: Henry Hicks, the Killam on the right, the SUB on the left, the quad, the turf field and the Northwest Arm. In Next.js, load it in a client component with `dynamic(..., { ssr: false })` and keep the two JPGs as the loading picture. The big tiger is our own logo. Don't swap in the Dalhousie logo or the D on the field without written permission.

The form asks: interested (yes, maybe, not for me), name, student email, age, phone type. "Not for me" hides the rest and only adds one to a count. Under 18 is refused and nothing is saved. To make it save:
1. Copy `starter/interest/interest.ts` to `web/lib/` and `route.ts` to `web/app/api/interest/`.
2. Put `data-save="/api/interest"` on `<html>`, and add the Turnstile widget inside the form.
3. Send yourself one, tap the link in the email, and check the row says confirmed. Unconfirmed rows go after 7 days (`login_tidy()`).

Already ran `schema.sql`? In a test project, start fresh. The `interest` table changed.

## Brand
`brand/` has the tiger mark, one-colour versions, app icons, favicon.ico, manifest and the share picture. Put favicon.ico, favicon-32.png, apple-touch-icon.png, icon-*.png and manifest.webmanifest in `public/`, and share-image.png as the Open Graph image. The mark is our own drawing. Never use the Dalhousie, Dal Tigers or DSU logos without written permission.

## Icons, scenes and empty screens
Everything is in `empty-screens/EMPTY-SCREENS.md`, with React Native code. Every page that loads data must use `pickState`, so it is never blank and an error never looks empty.
SVG files are in `brand/icons/` and `brand/scenes/`. See `pictures/Icons.png` for the full sheet.

## Motion
See MOTION.md.

## Make it feel instant
- Show the change first, send it second. A message appears at once as "Sent", and shows "Try again" if it failed.
- Index the columns you search by: messages (chat_id, created_at), matches (user_id), events (starts_at).
- Cache what rarely changes: events, prompts, quiz questions.
- Load the last 30 messages, then more as they scroll.
- Skeletons, not spinners.

## Chat details
- Supabase Realtime for messages, typing (broadcast, never saved) and seen.
- GIF search: Google closed the Tenor API on June 30, 2026. Use KLIPY or GIPHY through our server so the key stays secret. Set the strictest content rating, and show their credit where their rules ask. The eight tiger reactions in `brand/gifs/` are ours and work with no service.
- GIFs, songs, voice notes and drawings can all be reported.

## Calendar
Two kinds, never mixed:
1. **Events for everyone.** Added by admin, or sent in by a student and approved by admin. Table `events`.
2. **My calendar.** Private by default. Shared with one match at a time, as free times or everything. Table `calendar_shares`: owner, viewer, level, expires_at. Ends by itself on Sunday, on block, or when either person passes.
- Google and Outlook: read free/busy only, using the smallest scope. Google may ask for app verification, so start early.
- Apple and class timetable: calendar link or .ics upload.
- The server works out the overlap. Another person's phone never gets the raw calendar.
- Instagram: only business and creator accounts can connect, through Instagram's own login. New posts wait for admin approval. For anyone else, admin pastes the post link. Never ask for an Instagram password.

## Music
- Students paste Spotify links. Use Spotify's oEmbed for title and cover, and its embed player. No login.
- Do not build "Connect Spotify": since February 2026 a small app is limited to five connected users, and going past that needs a registered business with 250,000 monthly users.

## Screens

### Get in
| Screen | File | When |
|---|---|---|
| Welcome | AppWelcome | February |
| Sign up | AppSignup | February |
| Enter the code | AppCode | February |
| Can’t get in | AppCodeHelp | February |
| 18+ and house rules | AppAge | February |
| Who and what | AppPrefs | February |
| Add your photos | AppPhotos | February |
| Cute prompts | AppPrompts | February |
| 20 questions | AppQuiz | February |
| Free times | AppFree | February |
| You’re in | AppDone | February |

### Log in and verify
| Screen | File | When |
|---|---|---|
| Log in | AppLogin | February |
| Log in with a code | AppLoginCode | February |
| Wrong password | AppLoginWrong | February |
| Too many tries | AppLocked | February |
| Forgot password | AppForgot | February |
| Reset code | AppForgotCode | February |
| New password | AppNewPass | February |
| Password changed | AppPassDone | February |
| Verify it’s you | AppVerify | February |
| Take a selfie | AppSelfie | February |
| Check your selfie | AppSelfieCheck | February |
| Checking | AppVerifyWait | February |
| Verified | AppVerified | February |
| Selfie didn’t work | AppVerifyRetry | February |

### Match day
| Screen | File | When |
|---|---|---|
| Countdown home | AppHome | February |
| Secret crush | AppCrush | February |
| Waiting room | AppWaiting | February |
| Your three matches | AppReveal | February |
| Read, then see | AppUnblur | February |
| Why you matched | AppWhy | February |
| It’s mutual | AppMutual | February |
| No match this time | AppNoMatch | February |

### Talk
| Screen | File | When |
|---|---|---|
| Alerts inbox | AppAlerts | March |
| Chat list | AppChats | March |
| Chat with Theo | AppChat | March |
| Ask before calling | AppCallAsk | Later |
| Incoming call | AppCallIn | Later |
| Voice call | AppVoice | Later |
| Video call | AppVideo | Later |
| After the call | AppAfterCall | Later |

### Games for two
| Screen | File | When |
|---|---|---|
| Games for two | AppGames | March |
| Game: this or that | AppThisThat | March |
| Game: truth or dare | AppDare | March |
| Game: two truths | AppTruths | March |
| Game: finish mine | AppFinish | March |
| Game: date wheel. Both people add up to 10 ideas together, then spin both lists or one | AppWheel | March |
| Game result | AppGameEnd | March |

### More games for two
| Screen | File | When |
|---|---|---|
| All 13 games | AppGamesAll | March |
| Game: flag it | AppFlags | March |
| Game: guess me | AppGuess | March |
| Game: bad art | AppDraw | March |
| Game: hot takes | AppHotTake | March |
| Game: go deeper | AppDeep | March |
| Game: date bingo | AppBingo | March |
| Game: half a photo | AppHalf | March |
| Game: tied together | AppRope | March |

### Dates and events
| Screen | File | When |
|---|---|---|
| Connect a calendar | AppConnectCal | March |
| Share with one person | AppShareCal | March |
| When you’re both free | AppTogether | March |
| Add something | AppAddEvent | March |
| Dates home | AppDates | February |
| Date idea | AppIdea | February |
| Plan a date | AppPlan | March |
| Safety check-in | AppCheckin | March |
| Fake call | AppFakeCall | March |
| Get help | AppHelp | February |
| Campus events | AppEvents | February |
| Event | AppEvent | February |
| Calendar | AppCalendar | February |
| After the date | AppFeedback | March |

### You and safety
| Screen | File | When |
|---|---|---|
| Your profile | AppProfile | February |
| Alerts | AppNotify | February |
| Safety | AppSafety | February |
| Report or block | AppReport | February |
| Report sent | AppReported | February |
| Blocked people | AppBlocked | February |
| Privacy and your data | AppPrivacy | February |
| Delete account | AppDelete | February |
| Look | AppTheme | February |

### Profile and account
| Screen | File | When |
|---|---|---|
| Music you share | AppMusic | March |
| Edit profile | AppEditProfile | February |
| What your match sees | AppProfileView | February |
| Account and login | AppAccount | February |
| Where you’re logged in | AppDevices | February |
| Log out | AppLogout | February |

### When it’s empty
| Screen | File | When |
|---|---|---|
| No alerts | AppNoAlerts | February |
| No events this week | AppNoEvents | March |
| No dates planned | AppNoDates | March |
| No songs yet | AppNoSongs | March |
| Before match day | AppNotYet | February |
| You answered everyone | AppCaughtUp | February |
| Brand new chat | AppNewChat | March |
| No one to play with yet | AppNoGames | March |
| Waiting for their turn | AppTheirTurn | March |
| Empty date wheel | AppNoIdeas | March |
| No rope records | AppNoRecords | March |
| No calendar yet | AppNoCalendar | March |
| No shared free time | AppNoOverlap | March |
| No photos yet | AppNoPhotos | February |
| No prompts yet | AppNoPrompts | February |
| No secret crush | AppNoCrush | February |
| Nobody blocked | AppNoBlocked | February |
| No saved events | AppNoSaved | March |
| Search found nothing | AppNoResults | March |

### When things go wrong
| Screen | File | When |
|---|---|---|
| No chats yet | AppEmpty | February |
| Offline | AppOffline | February |
| Loading | AppLoading | February |
| Account removed | AppRemoved | February |
| Chat closed | AppChatEnded | March |
| Match ran out | AppExpired | February |
| Something broke | AppError | February |
| Page not found | AppNotFound | February |
| Closed for repairs | AppRepairs | February |
| Update needed | AppUpdate | February |
| Camera is off | AppNoCamera | February |
| Alerts are off | AppNoPush | February |
| Sign-ups closed | AppDoorsClosed | February |

### Admin, only you
| Screen | File | When |
|---|---|---|
| Admin: today | AdminHome | February |
| Admin: reports | AdminReports | February |
| Admin: selfie checks | AdminVerify | February |
| Admin: events for everyone | AdminEvents | February |
| Admin: match run | AdminMatch | February |
| Admin: no reports | AdminNoReports | February |
| Admin: no selfies to check | AdminNoSelfies | February |
| Admin: no events | AdminNoEvents | February |
| Admin: no sign-ups yet | AdminNoPeople | February |

### Style guide for the build
| Screen | File | When |
|---|---|---|
| Colours, type and parts | StyleGuide | February |
| Logo and icons | Logo | February |

## Order to build
1. Home page with the working form. This can go live first and collect names.
2. Style guide parts, Welcome, Sign up, code, 18+, Log in, Forgot password.
3. Prefs, photos, verify and selfie, prompts, quiz, free times.
4. Profile, edit profile, account and devices.
5. Countdown, waiting room, reveal, read then see, mutual, no match.
6. Safety, report, blocked, privacy, delete, and the five admin pages. Do these before sign-ups open.
7. Events, date ideas, secret crush.
8. March: chat with GIFs, then This or that, Flag it and Guess me, then the other games, music, calendar sharing, date planner and check-in.
9. Later: voice, then video.
