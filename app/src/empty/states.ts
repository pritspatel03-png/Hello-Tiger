import type { IconName } from './icons';
import type { SceneName } from './scenes';

// Every quiet page in the app, in one place. Change words here and nowhere else.
// {name} becomes your match's first name. {reason} comes from admin.
export type Action = 'retry' | 'nextWeek' | 'clearSearch' | 'emailUs' | 'openStore' | 'openSettings' | 'askPush' | 'waitlist' | 'appeal' | 'emailCode' | 'deleteMe' | 'logOut';
export type StateButton = { label: string; to?: string; act?: Action; kind?: 'quiet' | 'danger'; icon?: IconName };
export type State = { scene: SceneName; tall: number; title: string; text: string; small?: string; card?: [string, string]; heading?: string; back?: string; openers?: string[]; buttons: StateButton[] };

const states = {
  /** Matches tab, before 9:00 AM on match day: matches not released */
  notYet: {scene: "gift", tall: 382, title: "Still wrapped.", text: "Your matches open on Thursday, Feb 11 at 9:00 AM. No shaking the box.", heading: "Matches", buttons: [{label: "Back to the countdown", to: "/home"}]},
  /** Matches tab, every match answered: no match waiting for your yes or no */
  caughtUp: {scene: "hammock", tall: 412, title: "All caught up.", text: "You’ve answered everyone. If they say yes too, we’ll ring.", heading: "Matches", buttons: [{label: "See your chats", to: "/chat"}]},
  /** Matches tab, after release: you have no match this round */
  noMatch: {scene: "bench", tall: 312, title: "Not this round.", text: "We didn’t find someone we’d honestly introduce you to, so we’re not going to pretend. That’s about our numbers, not about you.", card: ["You’re first in line for March","Your answers are saved. We’ll tell you when the next round opens."], buttons: [{label: "See what’s on this week", to: "/events"},{label: "Remove my answers", to: "/privacy", kind: "quiet"}]},
  /** Home, Matches and Chat: they paused their own profile */
  paused: {scene: "hammock", tall: 412, title: "You’re on a break.", text: "Your profile is paused, so nobody sees you and your matches and chats are hidden. Nothing is deleted.", buttons: [{label: "Come back", to: "/privacy"}]},
  /** Home and Matches, after release: I had a match, but they all ran out or ended. True for every reason, so it never hints at a block */
  noneLeft: {scene: "melt", tall: 410, title: "That’s everyone.", text: "You have no open matches right now. We’ll tell you when the next round opens.", buttons: [{label: "See what’s on this week", to: "/events"}]},
  /** Opening a match that ended: the week passed without two yeses */
  expired: {scene: "melt", tall: 410, title: "Time ran out.", text: "The week went by without two yeses. We never say who didn’t answer.", buttons: [{label: "See your matches", to: "/matches"}]},
  /** Chat tab: no match said yes on both sides */
  noChats: {scene: "quiet", tall: 382, title: "Quiet in here.", text: "Chats open when you both say yes. First chance: match day, Feb 11.", buttons: [{label: "Make my prompts better", to: "/setup/prompts"}], heading: "Chat"},
  /** Inside a chat: mutual, and there are 0 messages */
  newChat: {scene: "table", tall: 270, title: "Somebody say hi.", text: "Tap one if your brain just went empty.", openers: ["Best donair spot. Go.","Who falls first at the Oval?","Tunnels or outside?"], buttons: []},
  /** Inside a chat: the match ended, was blocked or was removed */
  chatEnded: {scene: "cutline", tall: 400, title: "This chat is closed.", text: "One of you ended the match, so nobody can write here. You can still report something that happened.", buttons: [{label: "Back to chats", to: "/chat"},{label: "Report something", to: "/report", kind: "danger"}]},
  /** Games: no mutual match */
  noGames: {scene: "seesaw", tall: 420, title: "It takes two.", text: "Games open when you and a match both say yes. The rope game works with any friend.", back: "/dates", buttons: [{label: "Play the rope game", to: "/play/rope", icon: "game"}]},
  /** After your move in a game: you played, they have not */
  theirTurn: {scene: "glass", tall: 420, title: "{name}’s turn.", text: "We’ll ring when {name} has played. Your answer stays hidden until then.", back: "/dates", buttons: [{label: "Play something else", to: "/games/[id]"},{label: "Back to the chat", to: "/chat/[id]", kind: "quiet"}]},
  /** Date wheel: 0 ideas on the wheel */
  noIdeas: {scene: "blank", tall: 420, title: "Nothing to spin.", text: "Add one idea each and the wheel wakes up.", back: "/dates", buttons: [{label: "Add an idea", to: "/play/wheel", icon: "plus"}]},
  /** Rope record board: 0 teams on the board */
  noRecords: {scene: "podium", tall: 420, title: "First place is free.", text: "No team is on the board yet. Could be you two.", back: "/play/rope", buttons: [{label: "Go for the record", to: "/play/rope", icon: "play"}]},
  /** Dates tab: 0 dates planned */
  noDates: {scene: "plans", tall: 382, title: "Friday is wide open.", text: "When you and a match pick a time, it shows up here.", buttons: [{label: "Spin for a date idea", to: "/play/wheel", icon: "spin"}]},
  /** Campus events: 0 approved events this week */
  noEvents: {scene: "disco", tall: 420, title: "No plans on campus.", text: "Nothing this week. Know about something good? Add it and we’ll check it.", back: "/dates", buttons: [{label: "Add an event", to: "/add-event", icon: "plus"},{label: "Get date ideas instead", to: "/dates", kind: "quiet"}]},
  /** Saved events: 0 saved */
  noSaved: {scene: "jar", tall: 420, title: "Nothing saved.", text: "Save an event and it waits for you here.", back: "/events", buttons: [{label: "See this week", to: "/events"}]},
  /** Any search: 0 results and the search box is not empty */
  noResults: {scene: "dig", tall: 420, title: "Dug everywhere.", text: "Nothing matches that. Try one shorter word.", back: "/events", buttons: [{label: "Clear the search", act: "clearSearch", icon: "search"}]},
  /** My calendar: no calendar connected and 0 free times */
  noCalendar: {scene: "clocks", tall: 400, title: "When are you free?", text: "Connect a calendar, or tap in your free times. Nobody sees it until you share it.", back: "/dates", buttons: [{label: "Connect a calendar", to: "/connect-calendar", icon: "cal"},{label: "Tap in my times", to: "/setup/free", kind: "quiet"}]},
  /** When you are both free: both shared, 0 hours in common */
  noOverlap: {scene: "shift", tall: 410, title: "Zero overlap.", text: "You two are never free at the same time this week. It happens to the best tigers.", back: "/calendar", buttons: [{label: "Mark a time free", to: "/week", icon: "cal"},{label: "Suggest a time anyway", to: "/plan", kind: "quiet"}]},
  /** Alerts: 0 alerts */
  noAlerts: {scene: "bells", tall: 420, title: "Nothing yet.", text: "We only ring when something good happens. Match day is Feb 11 at 9:00 AM.", back: "/home", buttons: [{label: "Choose what rings", to: "/alert-settings"}]},
  /** Your photos: 0 photos */
  noPhotos: {scene: "frame", tall: 420, title: "Camera shy?", text: "Add your photos. Matches see them blurry until they’ve read your prompts.", back: "/you", buttons: [{label: "Add photos", to: "/setup/photos", icon: "cam"}]},
  /** Your prompts: 0 prompts */
  noPrompts: {scene: "pencil", tall: 420, title: "Blank page.", text: "Answer three prompts. It’s the first thing your match reads.", back: "/you", buttons: [{label: "Pick a prompt", to: "/setup/prompts", icon: "pen"}]},
  /** Your music: 0 songs */
  noSongs: {scene: "songs", tall: 420, title: "Awkward silence.", text: "Add up to three songs. Only your matches can hear your questionable taste.", back: "/you", buttons: [{label: "Add a song", to: "/music", icon: "music"}]},
  /** Secret crush: 0 crushes added */
  noCrush: {scene: "letter", tall: 420, title: "Nobody? Sure.", text: "Add someone quietly. They only find out if they add you too.", back: "/home", buttons: [{label: "Okay, fine", to: "/crush", icon: "heart"}]},
  /** Blocked people: 0 people blocked */
  noBlocked: {scene: "zen", tall: 420, title: "All peaceful.", text: "You haven’t blocked anyone. If you ever need to, it’s instant and they’re never told.", back: "/safety", buttons: [{label: "Block someone", to: "/blocked", kind: "quiet"}]},
  /** Any page: no internet and nothing saved to show */
  offline: {scene: "tunnel", tall: 430, title: "Lost in the tunnels?", text: "No signal. What you already saved is safe with us.", buttons: [{label: "Try again", act: "retry"}]},
  /** Any page: the request failed for another reason */
  error: {scene: "cables", tall: 410, title: "Well, that broke.", text: "It’s us, not you. Try again in a minute.", buttons: [{label: "Try again", act: "retry"},{label: "Email a real person", act: "emailUs", kind: "quiet"}]},
  /** A link to nowhere: the page does not exist */
  notFound: {scene: "map", tall: 420, title: "Wrong building.", text: "This page moved, or it was never here.", buttons: [{label: "Take me home", to: "/home", icon: "home"}]},
  /** Whole app: app_config.closed_message is set */
  repairs: {scene: "cone", tall: 420, title: "Closed for repairs.", text: "{reason}", buttons: [{label: "Check again", act: "retry"}]},
  /** Whole app: app version is below app_config.min_version */
  update: {scene: "sweater", tall: 420, title: "You outgrew this one.", text: "This version is too old to work safely. The new one takes about a minute.", buttons: [{label: "Get the update", act: "openStore", icon: "down"}]},
  /** Selfie and photo pages: camera permission denied */
  noCamera: {scene: "cap", tall: 410, title: "We can’t see you.", text: "The camera is off for Hello Tiger. Turn it on in Settings, or pick a photo you already have.", buttons: [{label: "Open Settings", act: "openSettings"},{label: "Pick a photo", to: "/setup/photos", kind: "quiet"}]},
  /** Alert settings and home: push permission denied */
  noPush: {scene: "muffs", tall: 410, title: "We can’t reach you.", text: "Alerts are off, so you could miss match day. We’ll still email you.", buttons: [{label: "Turn on alerts", act: "askPush", icon: "bell"},{label: "Email is fine", to: "/home", kind: "quiet"}]},
  /** Sign up: after 11:59 PM on February 10 */
  doorsClosed: {scene: "knock", tall: 410, title: "Doors are closed.", text: "Sign-ups ended Feb 10 at 11:59 PM. Leave your Dal email and we’ll tell you when the next round opens.", buttons: [{label: "Tell me next time", act: "waitlist"}]},
  /** Log in: five wrong passwords */
  locked: {scene: "nap", tall: 330, title: "Take a breather.", text: "Five wrong passwords in a row. Logging in is locked for 15 minutes to keep your account safe.", buttons: [{label: "Reset my password", to: "/forgot"},{label: "Email me a code instead", act: "emailCode", kind: "quiet"}]},
  /** Whole app: suspended for a week. {reason} is the day it ends */
  suspended: {scene: "door", tall: 330, title: "Time out.", text: "Someone on our team paused your account until {reason}. It opens again by itself.", small: "Nobody can see you until then. If we got it wrong, tell us.", buttons: [{label: "Ask for a second look", act: "appeal"},{label: "Delete my data", act: "deleteMe", kind: "quiet"},{label: "Log out", act: "logOut", kind: "quiet"}]},
  /** Whole app: account banned */
  removed: {scene: "door", tall: 330, title: "Your account is closed.", text: "We removed it because of {reason}. A person made this decision, not a computer.", small: "If we got it wrong, tell us within 14 days. Someone else on the team will look at it.", buttons: [{label: "Ask for a second look", act: "appeal"},{label: "Delete my data", act: "deleteMe", kind: "quiet"},{label: "Log out", act: "logOut", kind: "quiet"}]},
} satisfies Record<string, State>;

export type StateName = keyof typeof states;
export const STATES: Record<StateName, State> = states;
