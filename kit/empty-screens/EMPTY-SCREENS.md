# Empty screens kit

Every quiet page in Hello Tiger: 33 states for the phone app, 4 for admin, 41 moving scenes and 44 icons.

A page is never blank. It says what's going on, makes you smile, and gives you one thing to do.

## What's here

| Folder | What it is |
|---|---|
| `app/` | React Native code, ready to copy in |
| `../pictures/` | One picture per page |
| `../brand/scenes/` | The scenes as moving SVG files, for the website and admin |
| `../brand/icons/` | The icons, plus solid ones for the bottom bar |

| File in `app/` | What it does |
|---|---|
| `states.ts` | Every title, line and button. **Change words only here** |
| `EmptyState.tsx` | The whole page |
| `Scene.tsx` | One moving picture |
| `Icon.tsx` | One icon |
| `pickState.ts` | Decides which page to show |
| `pickState.test.ts` | Tests for that |
| `scenes.ts`, `icons.ts` | The drawings. Don't edit by hand |

## Set it up

```bash
npx expo install react-native-svg react-native-reanimated react-native-worklets react-native-safe-area-context expo-font expo-network
npx expo install @expo-google-fonts/anton @expo-google-fonts/inter
```

1. Copy `app/` to `src/empty/`.
2. In your root layout, load the fonts under these exact names:

```tsx
const [ready] = useFonts({
  Anton: Anton_400Regular,
  'Inter-Regular': Inter_400Regular,
  'Inter-Bold': Inter_700Bold,
  'Inter-ExtraBold': Inter_800ExtraBold,
});
```

3. Check the page addresses in `states.ts` match yours, like `/events` or `/games/wheel`.

## Use it

```tsx
const q = useQuery({ queryKey: ['chats'], queryFn: getChats });
const show = pickState(q, { online, empty: 'noChats' });

if (show === 'loading') return <ChatsSkeleton />;
if (show !== 'ready') return <EmptyState state={show} inTab on={{ retry: () => q.refetch() }} />;
return <ChatList chats={q.data} />;
```

Checks for the whole app go in the root layout, before any page:

```tsx
const gate = pickGate({ closedMessage, minVersion, appVersion, status });
if (gate) return <EmptyState state={gate} on={{ retry: reload, openStore }} />;
```

**One page is different.** `newChat` sits inside the chat, above the message box. Give it `onOpener={(line) => setText(line)}`. It fills the box and never sends by itself.

## Rules

1. **An error never looks empty.** "No chats" when the internet is down makes people think they were dropped. `pickState` checks offline, then error, then loading, then empty.
2. **Loading is not empty.** Show grey shapes first. Never flash an empty page for half a second.
3. **Old data beats an error page.** If a refresh fails, keep what's on screen and try again quietly.
4. **One gold button.** A second one is always an outline.
5. **Never blame, never guilt.** Not "Nobody likes you yet."
6. **Never leak.** Don't say who passed, who blocked or who didn't answer. `chatEnded` and `expired` are worded so nobody can tell.
7. **No jokes where it hurts.** Account closed has no tiger. Report sent stays serious.
8. **Update the dates** in `notYet`, `noChats`, `noAlerts` and `doorsClosed` for each round.

## Every state

### Matches

| State | Shows when | Title | Button |
|---|---|---|---|
| `notYet` | Matches tab, before 9:00 AM on match day: matches not released | Still wrapped. | Back to the countdown |
| `caughtUp` | Matches tab, every match answered: no match waiting for your yes or no | All caught up. | See your chats |
| `noMatch` | Matches tab, after release: you have no match this round | Not this round. | See what’s on this week, Remove my answers |
| `expired` | Opening a match that ended: 48 hours passed without two yeses | Time ran out. | See your matches |

### Chat

| State | Shows when | Title | Button |
|---|---|---|---|
| `noChats` | Chat tab: no match said yes on both sides | Quiet in here. | Make my prompts better |
| `newChat` | Inside a chat: mutual, and there are 0 messages | Somebody say hi. | Three lines to tap |
| `chatEnded` | Inside a chat: the match ended, was blocked or was removed | This chat is closed. | Back to chats, Report something |

### Games

| State | Shows when | Title | Button |
|---|---|---|---|
| `noGames` | Games: no mutual match | It takes two. | Play the rope game |
| `theirTurn` | After your move in a game: you played, they have not | [Name]’s turn. | Play something else, Back to the chat |
| `noIdeas` | Date wheel: 0 ideas on the wheel | Nothing to spin. | Add an idea |
| `noRecords` | Rope record board: 0 teams on the board | First place is free. | Go for the record |

### Dates and events

| State | Shows when | Title | Button |
|---|---|---|---|
| `noDates` | Dates tab: 0 dates planned | Friday is wide open. | Spin for a date idea |
| `noEvents` | Campus events: 0 approved events this week | No plans on campus. | Add an event, Get date ideas instead |
| `noSaved` | Saved events: 0 saved | Nothing saved. | See this week |
| `noResults` | Any search: 0 results and the search box is not empty | Dug everywhere. | Clear the search |
| `noCalendar` | My calendar: no calendar connected and 0 free times | When are you free? | Connect a calendar, Tap in my times |
| `noOverlap` | When you are both free: both shared, 0 hours in common | Zero overlap. | Try next week, Ask [Name] |

### Your profile

| State | Shows when | Title | Button |
|---|---|---|---|
| `noPhotos` | Your photos: 0 photos | Camera shy? | Add photos |
| `noPrompts` | Your prompts: 0 prompts | Blank page. | Pick a prompt |
| `noSongs` | Your music: 0 songs | Awkward silence. | Add a song |
| `noCrush` | Secret crush: 0 crushes added | Nobody? Sure. | Okay, fine |
| `noBlocked` | Blocked people: 0 people blocked | All peaceful. | Block someone |
| `noAlerts` | Alerts: 0 alerts | Nothing yet. | Choose what rings |

### Something is wrong

| State | Shows when | Title | Button |
|---|---|---|---|
| `offline` | Any page: no internet and nothing saved to show | Lost in the tunnels? | Try again |
| `error` | Any page: the request failed for another reason | Well, that broke. | Try again, Email a real person |
| `notFound` | A link to nowhere: the page does not exist | Wrong building. | Take me home |
| `repairs` | Whole app: app_config.closed_message is set | Closed for repairs. | Check again |
| `update` | Whole app: app version is below app_config.min_version | You outgrew this one. | Get the update |
| `noCamera` | Selfie and photo pages: camera permission denied | We can’t see you. | Open Settings, Pick a photo |
| `noPush` | Alert settings and home: push permission denied | We can’t reach you. | Turn on alerts, Email is fine |
| `doorsClosed` | Sign up: after 11:59 PM on February 10 | Doors are closed. | Tell me next time |
| `locked` | Log in: five wrong passwords | Take a breather. | Reset my password, Email me a code instead |
| `removed` | Whole app: account banned or suspended | Your account is closed. | Ask for a second look, Delete my data |

### Admin website

Use the SVG files from `../brand/scenes/` with an `<img>` tag. They move by themselves.

| Page | Scene | Title | Button |
|---|---|---|---|
| Reports, 0 open | zen | No reports. Good day. | See closed reports |
| Selfie checks, 0 waiting | hammock | Every selfie is checked. | Go to today |
| Events, 0 waiting | disco | Nothing on campus yet. | Add an event |
| Match run, 0 verified people | dig | Nobody to match yet. | Copy the link |

### Pages that use a scene but aren't empty

| Page | Scene |
|---|---|
| Report sent | guard |
| Checking your selfie | look |
| Selfie didn't work | dark |
| Forgot password | books |
| Blocked people, under the list | hide |
| Delete account | box |
| Log out | bye |
| No GIF found, inside the GIF picker | nogif |

The locked page has a countdown. Pass it in: `<EmptyState state="locked"><Timer /></EmptyState>`.

## Motion

- Each scene is a stack of layers. One to five of them move in a slow loop.
- **Reduce Motion:** the scene stands still at a good-looking moment.
- **Save battery:** pass `playing={false}` when the page isn't in front. `useIsFocused()` tells you.
- The tiger's tail wags in the SVG files, but not in the app, because it's inside another moving part.

## Prompts for Claude Code

1. "Read kit/empty-screens/EMPTY-SCREENS.md. Copy app/ to src/empty, load the fonts, and make a /dev/empty page that lists every state in STATES. I'll check each one against kit/pictures."
2. "Go through every page that loads data. Use pickState with the right state from the table. Make a grey loading version for each. Tell me about any page that has no state yet."
3. "Add pickGate to the root layout with app_config and the user's status."
4. "Wire the buttons that have an act: retry, nextWeek, clearSearch, emailUs, openStore, openSettings, askPush, waitlist and appeal."
5. "Test it: turn off the internet, sign in as a brand new student, deny the camera, and use an old version number. Show me a screenshot of each."

## Adding a new one

1. Pick a scene, or draw one: 390 x 300, ground at 240, flat colours, nothing important near the edges.
2. Add a line to `states.ts`. Title up to 22 letters, one or two short sentences, one button.
3. Add it to the page with `pickState`.

## Checked and not checked

- Checked: types pass on Expo SDK 58. All 33 states ran in an Expo app in a browser at 390 x 844, and one on a small 360 x 640 screen. Reduce Motion works. The 10 tests for `pickState` pass.
- **Not checked:** a real iPhone or Android phone. Test `repairs`, `noMatch` and `noAlerts` on an older Android first, since falling snow and layers cost the most there.
