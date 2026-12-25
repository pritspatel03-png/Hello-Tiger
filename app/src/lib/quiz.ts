// Question numbers are the ids the matcher uses (web/lib/match.ts). Change words freely, never reorder.
export const QUIZ: [string, string[]][] = [
  ['Crossing the Quad in February?', ['Embrace the snow', 'Tunnels, always', 'Run for it', 'Not leaving my bed']],
  ['Your spot in the Killam?', ['Silent floor, headphones on', 'The atrium, with a coffee', 'Napping in the stacks', 'I have never been']],
  ['Best way to say sorry?', ['Just say it', 'Food', 'A long text', 'I’m never wrong']],
  ['Friday night?', ['Out until late', 'A few friends, one couch', 'Asleep by eleven', 'Depends who’s asking']],
  ['How fast do you text back?', ['Right away', 'Within the hour', 'By tonight', 'I’m bad at it']],
  ['Plans for the weekend?', ['Booked a week ago', 'A rough idea', 'Decide that morning', 'What plans?']],
  ['A good first date?', ['Coffee and talking', 'A walk on the waterfront', 'Doing something silly', 'Food, lots of it']],
  ['Saturday morning?', ['Up early', 'Up by ten', 'Noon-ish', 'What morning?']],
  ['Drinking?', ['Never', 'Sometimes', 'Most weekends', 'Often']],
  ['Smoking or vaping?', ['Never', 'Rarely', 'Socially', 'Daily']],
  ['When you disagree?', ['Talk it out now', 'Cool off first', 'Make a joke', 'Let it go']],
  ['Time alone?', ['I need lots', 'Some every day', 'A little is fine', 'I’d rather have company']],
  ['Holding hands in public?', ['Always', 'Sometimes', 'Rarely', 'Please no']],
  ['Grades?', ['Everything', 'Pretty important', 'Pass and live', 'What grades?']],
  ['How do you show you care?', ['Time together', 'Kind words', 'Doing things', 'Small gifts']],
  ['What makes you laugh?', ['Dry one-liners', 'Total nonsense', 'Teasing', 'Memes']],
  ['Pets?', ['Dogs', 'Cats', 'Both', 'No thanks']],
  ['Exercise?', ['Most days', 'A few times a week', 'Walking to class', 'Absolutely not']],
  ['After graduation?', ['Stay in Halifax', 'Go back home', 'Somewhere big', 'No idea yet']],
  ['What matters most?', ['Honesty', 'Kindness', 'Humour', 'Drive']],
];
export const PROMPTS = ['My 2 AM donair order is', 'At the Killam I’m pretending to', 'Our first date is free. We’re', 'Teach me to skate and I’ll teach you', 'I’d cross the Quad in a snowstorm for', 'Green flag: you bring'];
export const GENDERS = ['Man', 'Woman', 'Non-binary', 'Rather not say'];
export const WANTS = ['Men', 'Women', 'Non-binary people', 'Everyone'];
export const HOPES = ['Something real', 'Something casual', 'New friends', 'Not sure yet'];
export const FACULTIES = ['Arts', 'Science', 'Computer Science', 'Engineering', 'Commerce', 'Health', 'Law', 'Other'];
export const YEARS = ['1st', '2nd', '3rd', '4th', '5th+', 'Grad'];
export const POSES = ['Hold up two fingers', 'Touch your nose', 'Wave with one hand', 'Thumbs up'];
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const TIMES = ['day', 'evening', 'late'];
export const MATCH_DAY = new Date('2027-02-11T09:00:00-04:00');
// From dal.ca (campus security, emergencies). Call it once yourself before launch.
export const DAL_SECURITY = '902-494-4109';
// Fill in once the address exists. Buttons that would write to it stay hidden while this is empty.
export const SUPPORT_EMAIL = '';
