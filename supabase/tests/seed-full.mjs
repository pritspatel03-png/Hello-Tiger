// LOCAL ONLY. Twenty-six made-up students with drawn photos, for clicking through every screen. Nobody here is real.
//   node seed-full.mjs          matches are out: chats, games, calls, plans, alerts, reports
//   node seed-full.mjs before   nobody is matched yet, to practise the match run in /admin
// Safe to run again: it deletes only the people it made (zz000101 to zz000126), then makes them fresh. Run it again when the 48 hours are up.
import { execSync } from 'node:child_process';
import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { score } from '../../web/lib/match.ts';
import { hobby, portrait } from './seed/art.mjs';
const sharp = createRequire(new URL('../../web/package.json', import.meta.url))('sharp');

const before = process.argv[2] === 'before';
const env = Object.fromEntries(execSync('npx -y supabase status -o env', { cwd: new URL('../..', import.meta.url), encoding: 'utf8' })
  .split('\n').map((l) => l.match(/^(\w+)="?(.*?)"?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
assert.match(env.API_URL, /^http:\/\/(127\.0\.0\.1|localhost):/, 'local only');
const root = createClient(env.API_URL, env.SECRET_KEY, { auth: { persistSession: false } });
const sql = (q) => execSync('docker exec -i supabase_db_Hello-Tiger psql -U postgres -v ON_ERROR_STOP=1 -qtA', { input: q, encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
const t = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replaceAll("'", "''")}'`), list = (a, as = 'text[]') => `array[${a.map((x) => (typeof x === 'number' ? x : t(x))).join()}]::${as}`;
const ago = (min) => new Date(Date.now() - min * 60000).toISOString(), H = 60, D = 1440;
// the same ids every time, so running it again replaces and never piles up
const uid = (s) => { const h = createHash('sha256').update('hello-tiger-seed ' + s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
// a time in Halifax, `day` days from today
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Halifax' }).format(new Date());
const at = (day, time) => `((date '${today}' + ${day}) + time '${time}') at time zone 'America/Halifax'`;

const Q = ['My 2 AM donair order is', 'At the Killam I’m pretending to', 'Our first date is free. We’re', 'Teach me to skate and I’ll teach you', 'I’d cross the Quad in a snowstorm for', 'Green flag: you bring'];
const M = ['Men'], WO = ['Women'], ALL = ['Everyone'];
const SONG = { brightside: '3n3Ppam7vgaVa1iaRUc9Lp', queen: '4u7EnebtmKWzUH433cf5Qv', lights: '0VjIjW4GlUZAMYd2vXMi3b', sweater: '2QjOHCTQ1Jl3zawyYOpxh6', riptide: '3JvrhDOgAt6p7K8mDyZwRd', dreams: '0ofHAoxe9vBkTCp2UQIavz', asitwas: '4LRPiXqCikLlN15c3yImP7', cruel: '1BxfuPKGuaTgP7aM0Bbdwr', heat: '02MWAaffLxlfxAUY7c5dvx', someone: '7qEHsqek33rTcFNT9PFqLf' };
// prompts: [question number, answer]. mind: people with the same letter answer most of the quiz alike
const P = [
  { name: 'Maya', gender: 'Woman', wants: ALL, hope: 'Something real', year: '3rd', faculty: 'Science', born: '2005-04-12', mind: 'a', contact: '@maya.made.up', free: [2, 5, 8, 14, 16, 17], songs: ['sweater', 'dreams', 'riptide'], prompts: [[0, 'Extra sauce, no onions, zero regrets'], [2, 'on the ferry, arguing about which seagull is in charge'], [5, 'snacks to the library and share them loudly']],
    look: { style: 'long', hair: '#5a3220', skin: '#e8b48c', top: '#e4572e', coat: '#38567d', hat: '#e4572e', scarf: '#ffc42e', grin: 1 }, shots: ['campus', 'oval', 'cat'], voice: 'voice-1' },
  { name: 'Theo', gender: 'Man', wants: WO, hope: 'Something real', year: '3rd', faculty: 'Engineering', born: '2005-01-30', mind: 'a', contact: '@theo.made.up', free: [2, 5, 8, 11, 16], songs: ['brightside', 'heat', 'queen'], prompts: [[0, 'A large, then a second one I call breakfast'], [3, 'how to fix a bike with one wrench and hope'], [4, 'a cinnamon bun that is still warm']],
    look: { style: 'short', hair: '#2b1d16', skin: '#c98d62', top: '#3f7c6e', hoodie: 1, coat: '#6b3b2a', hat: '#ffc42e', scarf: '#e4572e', glasses: '#2b1d16', beard: 1 }, shots: ['harbour', 'campus', 'bike'], voice: 'voice-2' },
  { name: 'Amara', gender: 'Woman', wants: M, hope: 'Something real', year: '4th', faculty: 'Health', born: '2004-08-19', mind: 'a', contact: null, free: [2, 5, 7, 16, 19], songs: ['cruel', 'asitwas'], prompts: [[1, 'study. I’m naming the pigeons outside'], [2, 'at the Seaport market, splitting something with too much cheese'], [5, 'a spare pair of mittens without being asked']],
    look: { style: 'afro', hair: '#1f1512', skin: '#7a4a2e', top: '#38567d', coat: '#8c2f45', hat: '#fff7e2', scarf: '#ffc42e', earrings: 1 }, shots: ['cafe', 'campus', 'books'] },
  { name: 'Jonah', gender: 'Man', wants: WO, hope: 'Something real', year: '2nd', faculty: 'Computer Science', born: '2006-02-03', mind: 'a', contact: '@jonah.made.up', free: [1, 2, 5, 14], songs: ['heat'], prompts: [[1, 'understand recursion. See: recursion'], [3, 'how to beat anyone at one board game, guaranteed'], [0, 'Garlic fingers. I will defend this']],
    look: { style: 'curly', hair: '#7a3b1f', skin: '#e8b48c', top: '#f0b83f', hoodie: 1, coat: '#2f6b5e', hat: '#38567d', scarf: '#e4572e', freckles: 1, glasses: '#2b1d16' }, shots: ['gardens', 'oval', 'games'] },
  { name: 'Elise', gender: 'Non-binary', wants: ALL, hope: 'Something real', year: '4th', faculty: 'Arts', born: '2004-11-07', mind: 'a', contact: '@elise.made.up', free: [5, 8, 16, 17], songs: ['dreams', 'someone'], prompts: [[4, 'the last copy of a book I already own'], [2, 'in the Public Gardens, giving every duck a backstory'], [5, 'a pen. I have lost mine again']],
    look: { style: 'bob', hair: '#c9803f', skin: '#f3cdb0', top: '#8c2f45', coat: '#2f6b5e', hat: '#ffc42e', scarf: '#fff7e2', freckles: 1 }, shots: ['library', 'campus', 'camera'] },
  { name: 'Nora', gender: 'Woman', wants: M, hope: 'Something real', year: '2nd', faculty: 'Commerce', born: '2006-06-21', mind: 'a', contact: null, free: [2, 8, 11, 17], songs: ['cruel'], prompts: [[1, 'read. The atrium is just good theatre'], [3, 'how to win at pool using mostly luck'], [5, 'an umbrella to Halifax, like an optimist']],
    look: { style: 'wavy', hair: '#d9a24a', skin: '#f3cdb0', top: '#3f7c6e', coat: '#e4572e', hat: '#fff7e2', scarf: '#38567d', grin: 1, earrings: 1, eyes: '#3f6f8c' }, shots: ['cafe', 'oval', 'coffee'] },
  { name: 'Liam', gender: 'Man', wants: WO, hope: 'Something casual', year: '4th', faculty: 'Commerce', born: '2004-03-15', mind: 'b', contact: '@liam.made.up', free: [2, 14, 15, 17], songs: ['brightside', 'lights'], prompts: [[0, 'Whatever the person ahead of me got'], [2, 'skating badly at the Oval, holding on to the boards'], [4, 'tickets, or honestly just good gossip']],
    look: { style: 'wavy', hair: '#c9803f', skin: '#f3cdb0', top: '#38567d', coat: '#2b2b2b', hat: '#e4572e', scarf: '#fff7e2', grin: 1, eyes: '#3f6f8c' }, shots: ['oval', 'harbour', 'hockey'] },
  { name: 'Sofia', gender: 'Woman', wants: ALL, hope: 'Something casual', year: '3rd', faculty: 'Arts', born: '2005-09-02', mind: 'b', contact: '@sofia.made.up', free: [2, 14, 17, 20], songs: ['lights', 'asitwas'], prompts: [[1, 'write an essay. It is a playlist'], [3, 'three salsa steps, which is all you need'], [5, 'your own opinions and an extra fork']],
    look: { style: 'bun', hair: '#17120f', skin: '#e2b088', top: '#e4572e', coat: '#8c2f45', hat: '#38567d', scarf: '#ffc42e', earrings: 1 }, shots: ['harbour', 'campus', 'guitar'] },
  { name: 'Hana', gender: 'Woman', wants: ALL, hope: 'Something casual', year: '3rd', faculty: 'Computer Science', born: '2005-12-11', mind: 'b', contact: null, free: [2, 5, 14], songs: ['queen'], prompts: [[0, 'Half now, half cold tomorrow at eleven'], [1, 'debug. I am reading the menu'], [4, 'a dog I have not met yet']],
    look: { style: 'bob', hair: '#17120f', skin: '#f0c8a0', top: '#ffc42e', hoodie: 1, coat: '#38567d', hat: '#fff7e2', scarf: '#e4572e', glasses: '#8c2f45' }, shots: ['room', 'campus', 'dog'] },
  { name: 'Owen', gender: 'Man', wants: ALL, hope: 'New friends', year: '1st', faculty: 'Science', born: '2008-01-17', mind: 'c', contact: null, free: [0, 1, 4, 13], songs: ['riptide'], prompts: [[1, 'know where the quiet floor is'], [2, 'walking Point Pleasant until our phones die'], [5, 'a deck of cards everywhere you go']],
    look: { style: 'fade', hair: '#17120f', skin: '#5e3823', top: '#3f7c6e', coat: '#e4572e', hat: '#38567d', scarf: '#fff7e2', grin: 1 }, shots: ['campus', 'oval', 'games'] },
  { name: 'Zara', gender: 'Woman', wants: ALL, hope: 'New friends', year: '1st', faculty: 'Law', born: '2007-10-05', mind: 'c', contact: '@zara.made.up', free: [1, 4, 13, 16], songs: ['someone', 'heat'], prompts: [[2, 'finding the best hot chocolate in the city, with a scorecard'], [4, 'a front row seat to someone else’s debate'], [3, 'how to fold a paper crane in one minute']],
    look: { style: 'hijab', hair: '#3f7c6e', skin: '#d9a279', top: '#f0b83f', coat: '#38567d', hat: '#e4572e', scarf: '#ffc42e', grin: 1 }, shots: ['library', 'campus', 'plants'] },
  { name: 'Kai', gender: 'Man', wants: ALL, hope: 'Something real', year: 'Grad', faculty: 'Science', born: '2001-05-28', mind: 'c', contact: '@kai.made.up', free: [7, 10, 16, 17], songs: ['dreams', 'sweater'], prompts: [[1, 'finish my thesis. Ask me in April'], [2, 'watching the harbour from the boardwalk with bad coffee'], [5, 'questions. The strange ones']],
    look: { style: 'long_m', hair: '#4a2d1e', skin: '#e2b088', top: '#38567d', coat: '#2f6b5e', hat: '#8c2f45', scarf: '#ffc42e', beard: 1 }, shots: ['library', 'harbour', 'guitar'] },
  { name: 'Ines', gender: 'Woman', wants: ALL, hope: 'Something real', year: 'Grad', faculty: 'Health', born: '2002-07-09', mind: 'c', contact: '@ines.made.up', free: [7, 10, 13, 17], songs: ['asitwas', 'riptide', 'someone'], prompts: [[0, 'One small donair and a large glass of water. I know'], [3, 'how to make the soup my whole family fights over'], [4, 'a really good loaf of bread']],
    look: { style: 'braids', hair: '#1f1512', skin: '#6b4029', top: '#f0b83f', coat: '#e4572e', hat: '#fff7e2', scarf: '#3f7c6e', grin: 1 }, shots: ['gardens', 'campus', 'plants'] },
  { name: 'Noah', gender: 'Man', wants: WO, hope: 'Not sure yet', year: '2nd', faculty: 'Law', born: '2006-03-24', mind: 'b', contact: null, free: [3, 6, 12], songs: ['queen', 'brightside'], prompts: [[0, 'Pizza. I panicked'], [1, 'not notice that you also took the window seat'], [5, 'a charger, because mine is at home']],
    look: { style: 'short', hair: '#7a3b1f', skin: '#f3cdb0', top: '#8c2f45', hoodie: 1, coat: '#38567d', hat: '#3f7c6e', scarf: '#fff7e2', freckles: 1 }, shots: ['room', 'campus', 'donair'] },
  { name: 'Chloe', gender: 'Woman', wants: M, hope: 'Not sure yet', year: '2nd', faculty: 'Arts', born: '2006-09-13', mind: 'b', contact: '@chloe.made.up', free: [3, 6, 9, 12], songs: ['cruel', 'lights', 'sweater'], prompts: [[2, 'in a photo booth, taking it far too seriously'], [3, 'how to draw a horse that looks like a horse'], [5, 'enthusiasm to other people’s hobbies']],
    look: { style: 'curly', hair: '#2b1d16', skin: '#c98d62', top: '#3f7c6e', coat: '#ffc42e', hat: '#8c2f45', scarf: '#fff7e2', earrings: 1, grin: 1 }, shots: ['cafe', 'oval', 'camera'] },
  { name: 'Ravi', gender: 'Man', wants: WO, hope: 'Something real', year: '5th+', faculty: 'Engineering', born: '2003-02-08', mind: 'a', contact: null, free: [2, 5, 8], songs: ['heat', 'dreams'], status: 'paused', prompts: [[1, 'sleep. The stacks are very warm'], [4, 'the last bus of the night'], [0, 'Double everything, split two ways']],
    look: { style: 'short', hair: '#17120f', skin: '#a86b43', top: '#f0b83f', coat: '#2b2b2b', hat: '#ffc42e', scarf: '#3f7c6e', beard: 1, grin: 1 }, shots: ['harbour', 'campus', 'books'] },
  // waiting for a selfie check in /admin
  { name: 'Grace', gender: 'Woman', wants: ALL, hope: 'New friends', year: '1st', faculty: 'Other', born: '2007-12-01', mind: 'c', contact: null, free: [1, 4, 7], songs: ['riptide'], pose: 'Hold up two fingers', prompts: [[2, 'at a trivia night, losing with confidence'], [4, 'fresh snow that nobody has stepped on'], [5, 'a second hot chocolate']],
    look: { style: 'long', hair: '#d9a24a', skin: '#f3cdb0', top: '#3f7c6e', coat: '#e4572e', hat: '#38567d', scarf: '#ffc42e', eyes: '#3f7c6e' }, shots: ['room', 'campus', 'skates'] },
  { name: 'Ben', gender: 'Man', wants: WO, hope: 'Something casual', year: '3rd', faculty: 'Engineering', born: '2005-05-05', mind: 'b', contact: null, free: [2, 14, 17], songs: ['brightside'], pose: 'Thumbs up', prompts: [[0, 'The big one. I walked here'], [1, 'be on a call so nobody takes my table'], [3, 'how to change a tire in the rain']],
    look: { style: 'fade', hair: '#2b1d16', skin: '#a86b43', top: '#e4572e', coat: '#2f6b5e', hat: '#fff7e2', scarf: '#38567d' }, shots: ['oval', 'harbour', 'hockey'] },
  // stopped half way through signing up: no photos, prompts or quiz yet
  { name: 'Dev', gender: 'Man', wants: WO, hope: null, year: '1st', faculty: 'Computer Science', born: '2007-08-30', mind: 'a', contact: null, free: [], songs: [], prompts: [], half: true },
  { name: 'Alex', gender: 'Rather not say', wants: ALL, hope: 'New friends', year: 'Grad', faculty: 'Other', born: '2000-10-10', mind: 'c', contact: null, free: [1, 4], songs: ['queen'], admin: true, prompts: [[1, 'relax. I run this app'], [2, 'somewhere public and busy, as our own safety page says'], [5, 'a sense of humour to a meeting']],
    look: { style: 'bun', hair: '#5a3220', skin: '#e8b48c', top: '#2b2b2b', hoodie: 1, coat: '#38567d', hat: '#ffc42e', scarf: '#e4572e', glasses: '#e4572e' }, shots: ['campus', 'library', 'coffee'] },
  { name: 'Mateo', gender: 'Man', wants: WO, hope: 'Something real', year: '3rd', faculty: 'Arts', born: '2005-03-03', mind: 'a', contact: null, free: [2, 5, 8, 16], songs: ['asitwas', 'riptide'], prompts: [[2, 'reading old maps at a table by the window'], [3, 'how to make coffee that forgives you'], [5, 'a book and forget to open it']],
    look: { style: 'long_m', hair: '#17120f', skin: '#c98d62', top: '#e4572e', coat: '#38567d', hat: '#3f7c6e', scarf: '#ffc42e', grin: 1 }, shots: ['cafe', 'campus', 'coffee'] },
  { name: 'Aisha', gender: 'Woman', wants: M, hope: 'Something real', year: '3rd', faculty: 'Engineering', born: '2005-07-18', mind: 'a', contact: '@aisha.made.up', free: [2, 5, 11, 16], songs: ['heat', 'someone'], prompts: [[1, 'be a morning person'], [3, 'how to solder without burning the table'], [4, 'a perfectly toasted bagel']],
    look: { style: 'hijab', hair: '#8c2f45', skin: '#a86b43', top: '#38567d', coat: '#2f6b5e', hat: '#e4572e', scarf: '#ffc42e', glasses: '#2b1d16' }, shots: ['room', 'campus', 'books'] },
  { name: 'Lucas', gender: 'Man', wants: ALL, hope: 'New friends', year: '1st', faculty: 'Commerce', born: '2008-02-14', mind: 'c', contact: null, free: [1, 4, 13], songs: ['queen'], prompts: [[0, 'Two, because one gets lonely'], [2, 'learning to curl from people twice our age'], [5, 'the good snacks, not the healthy ones']],
    look: { style: 'curly', hair: '#d9a24a', skin: '#f3cdb0', top: '#3f7c6e', coat: '#8c2f45', hat: '#ffc42e', scarf: '#fff7e2', freckles: 1, grin: 1 }, shots: ['oval', 'harbour', 'skates'] },
  { name: 'Mei', gender: 'Woman', wants: ALL, hope: 'Something casual', year: '4th', faculty: 'Science', born: '2004-05-22', mind: 'b', contact: '@mei.made.up', free: [2, 14, 17], songs: ['dreams', 'cruel'], prompts: [[1, 'count how many people are also pretending'], [3, 'how to fold forty dumplings an hour'], [4, 'the northern lights, or decent wifi']],
    look: { style: 'long', hair: '#17120f', skin: '#f0c8a0', top: '#8c2f45', hoodie: 1, coat: '#e4572e', hat: '#38567d', scarf: '#fff7e2', earrings: 1 }, shots: ['harbour', 'oval', 'plants'] },
  { name: 'Isaac', gender: 'Man', wants: WO, hope: 'Something casual', year: '3rd', faculty: 'Health', born: '2005-11-29', mind: 'b', contact: null, free: [2, 6, 14, 15], songs: ['brightside', 'heat'], prompts: [[0, 'Extra pita, and I will not explain'], [2, 'at the pool table, both pretending we know angles'], [5, 'good news before anyone asks for it']],
    look: { style: 'afro', hair: '#17120f', skin: '#6b4029', top: '#f0b83f', coat: '#2f6b5e', hat: '#e4572e', scarf: '#38567d', grin: 1 }, shots: ['gardens', 'campus', 'hockey'] },
  { name: 'Tara', gender: 'Woman', wants: M, hope: 'Not sure yet', year: '2nd', faculty: 'Health', born: '2006-04-08', mind: 'b', contact: null, free: [3, 6, 14], songs: ['sweater'], prompts: [[1, 'have finished the reading'], [4, 'my own bed, which is the wrong direction'], [5, 'calm to a group project']],
    look: { style: 'braids', hair: '#2b1d16', skin: '#a86b43', top: '#3f7c6e', coat: '#ffc42e', hat: '#8c2f45', scarf: '#fff7e2', glasses: '#2b1d16', grin: 1 }, shots: ['library', 'oval', 'cat'] },
].map((p, i) => ({ ...p, n: i, email: `zz0001${String(i + 1).padStart(2, '0')}@dal.ca`, id: uid('person ' + (i + 1)) }));
const by = Object.fromEntries(P.map((p) => [p.name, p]));
// both people are free in the evening they planned: Maya and Theo in two days, Liam and Sofia tomorrow
const evening = (day) => ((new Date(today + 'T12:00:00Z').getUTCDay() + 6 + day) % 7) * 3 + 1;
for (const [names, day] of [[['Maya', 'Theo'], 2], [['Liam', 'Sofia'], 1]]) for (const n of names) by[n].free = [...new Set([...by[n].free, evening(day)])].sort((a, b) => a - b);

// quiz: everyone with the same mind starts from the same answers, then changes about one in four
const CHOICES = 4, roll = (s) => parseInt(createHash('sha256').update(s).digest('hex').slice(0, 8), 16);
for (const p of P) p.answers = p.half ? {} : Object.fromEntries(Array.from({ length: 20 }, (_, q) => [q + 1, [roll(roll(`${p.name} ${q}`) % 4 ? `${p.mind} ${q}` : `own ${p.name} ${q}`) % CHOICES, 1]]));

// ---------- check the words before anything is saved: the app's own limits and lists ----------
const quiz = readFileSync(new URL('../../app/src/lib/quiz.ts', import.meta.url), 'utf8');
for (const p of P) {
  for (const x of [p.gender, p.year, p.faculty, ...p.wants, p.hope, p.pose, ...p.prompts.map(([q]) => Q[q])].filter(Boolean)) assert.ok(quiz.includes(`'${x}'`), `${p.name}: "${x}" is not in quiz.ts`);
  for (const [, a] of p.prompts) assert.ok(a.length <= 80, `${p.name}: too long: ${a}`);
  assert.equal(new Set(p.prompts.map(([q]) => q)).size, p.half ? 0 : 3, p.name);
}
const WANTS = { Man: 'Men', Woman: 'Women', 'Non-binary': 'Non-binary people' }, likes = (a, b) => a.wants.includes('Everyone') || a.wants.includes(WANTS[b.gender]);
const student = (p) => ({ id: p.id, year: p.year, gender: p.gender, wants: p.wants, hopingFor: p.hope, free: p.free, answers: p.answers });

// ---------- out with the last run, files first ----------
const range = "email ~ '^zz0001(0[1-9]|1[0-9]|2[0-6])@dal\\.ca$'";
const files = sql(`select o.bucket_id || ' ' || o.name from storage.objects o join login.accounts a on split_part(o.name, '/', 1) = a.id::text where a.${range}`).split('\n').filter(Boolean).map((x) => x.split(' '));
for (const bucket of new Set(files.map(([b]) => b))) { const { error } = await root.storage.from(bucket).remove(files.filter(([b]) => b === bucket).map(([, n]) => n)); if (error) throw error; }
const EVENTS = Array.from({ length: 7 }, (_, i) => uid('event ' + i));
sql(`alter table public.admin_log disable trigger final; delete from public.admin_log where admin = '${by.Alex.id}'; alter table public.admin_log enable trigger final;
delete from public.reports where reporter in (select id from login.accounts where ${range}) or about in (select id from login.accounts where ${range});
delete from public.events where id = any (${list(EVENTS, 'uuid[]')}); delete from public.interest where email like 'zz0002%'; delete from public.not_interested where day in (date '${today}' - 1, date '${today}' - 2); delete from login.accounts where ${range};`);

// ---------- photos: big, small, and a tiny blurry one, the same as uploadPhoto in the app ----------
const put = async (bucket, path, body, contentType) => { const { error } = await root.storage.from(bucket).upload(path, body, { contentType, upsert: true }); if (error) throw error; return path; };
const jpg = (img, width, quality) => sharp(img).resize(width).jpeg({ quality }).toBuffer();
for (const p of P.filter((x) => !x.half)) {
  const [one, two, thing] = p.shots, drawn = [portrait(p.look, one, p.n + 1), portrait(p.look, two, p.n + 4, { winter: true }), hobby(thing, p.n + 1)];
  p.photos = await Promise.all(drawn.map(async (svg, i) => {
    const img = Buffer.from(svg), base = `${p.id}/${uid(`photo ${p.n} ${i}`)}`;
    const [big] = await Promise.all([put('photos', base + '-l.jpg', await jpg(img, 1000, 82), 'image/jpeg'), put('photos', base + '-s.jpg', await jpg(img, 400, 78), 'image/jpeg'), put('blurs', base + '.jpg', await jpg(img, 20, 50), 'image/jpeg')]);
    return [big, base + '.jpg'];
  }));
  if (p.voice) p.voicePath = await put('voice', `${p.id}/${uid('prompt voice ' + p.n)}.webm`, readFileSync(new URL(`./seed/${p.voice}.webm`, import.meta.url)), 'audio/webm');
  if (p.pose) p.selfie = await put('selfies', `${p.id}/${uid('selfie ' + p.n)}.jpg`, await jpg(Buffer.from(portrait(p.look, 'room', p.n + 2, { pose: p.pose })), 800, 80), 'image/jpeg');
}

// ---------- people ----------
const salt = randomBytes(16), hash = `scrypt$${salt.toString('base64')}$${scryptSync('a long made up sentence', salt, 32, { N: 2 ** 16, r: 8, p: 2, maxmem: 256 * 1024 * 1024 }).toString('base64')}`; // the same shape as hashPassword in web/lib/login.ts
let out = 'begin;\n'; const add = (q) => (out += q + ';\n');
for (const p of P) {
  const joined = ago((27 - p.n) * D);
  add(`insert into login.accounts (id, email, pass_hash, created_at) values ('${p.id}', '${p.email}', '${hash}', '${joined}')`);
  add(`insert into public.profiles (id, first_name, faculty, year, verified, status, created_at) values ('${p.id}', ${t(p.name)}, ${t(p.faculty)}, ${t(p.year)}, ${!p.pose && !p.half}, '${p.status ?? 'active'}', '${joined}')`);
  add(`insert into public.private_details (user_id, birth_date, adult_confirmed_at, gender, wants, hoping_for, contact, free_slots, alerts) values ('${p.id}', '${p.born}', now(), ${t(p.gender)}, ${list(p.wants)}, ${t(p.hope)}, ${t(p.contact)}, ${list(p.free, 'smallint[]')}, '{match,mutual,chat,events}')`);
  p.prompts.forEach(([q, a], i) => add(`insert into public.prompts (user_id, slot, question, answer, voice_path) values ('${p.id}', ${i + 1}, ${t(Q[q])}, ${t(a)}, ${i === 0 ? t(p.voicePath) : 'null'})`));
  p.photos?.forEach(([big, blur], i) => add(`insert into public.photos (user_id, slot, path, blur_path, okayed_at) values ('${p.id}', ${i + 1}, '${big}', '${blur}', ${p.pose ? 'null' : 'now()'})`));
  p.songs.forEach((s, i) => add(`insert into public.profile_songs (user_id, slot, song) values ('${p.id}', ${i + 1}, 'track/${SONG[s]}')`));
  for (const [q, [v]] of Object.entries(p.answers)) add(`insert into public.answers (user_id, question_id, value) values ('${p.id}', ${q}, ${v})`);
  if (p.pose) add(`insert into public.verifications (user_id, path, pose, created_at) values ('${p.id}', '${p.selfie}', ${t(p.pose)}, '${ago(35 + p.n * 4)}')`);
  if (p.admin) add(`insert into public.admins (user_id) values ('${p.id}')`);
}
const crush = (a, b) => add(`insert into public.crushes (from_user, target_hash, hint) values ('${by[a].id}', private.email_hash('${by[b].email}'), private.hint('${by[b].email}'))`);
crush('Noah', 'Chloe'); crush('Chloe', 'Noah'); crush('Maya', 'Kai'); // the first two picked each other
add(`insert into public.blocks (blocker, blocked) values ('${by.Sofia.id}', '${by.Ravi.id}')`);
add(`insert into public.early_blocks (blocker, target_hash, hint) values ('${by.Maya.id}', private.email_hash('zz000199@dal.ca'), private.hint('zz000199@dal.ca'))`);

// ---------- this week ----------
const busy = (who, day, from, to, label, source = 'me') => add(`insert into public.busy_times (user_id, starts_at, ends_at, label, source) values ('${by[who].id}', ${at(day, from)}, ${at(day, to)}, ${t(label)}, '${source}')`);
for (const [d, a, b, l] of [[0, '18:00', '20:00', 'Group project'], [1, '10:00', '11:30', 'Chem lab'], [2, '13:00', '14:30', 'Statistics'], [3, '17:30', '19:00', 'Shift at the café'], [5, '11:00', '12:00', 'Call home']]) busy('Maya', d, a, b, l);
for (const [d, a, b, l] of [[1, '09:30', '11:00', 'Statics lecture'], [3, '17:00', '18:30', 'Intramural hockey'], [4, '14:00', '16:00', 'Bike co-op']]) busy('Theo', d, a, b, l);
for (const [d, a, b, l] of [[1, '12:00', '13:00', 'Supervisor meeting'], [3, '18:00', '20:00', 'Choir']]) busy('Ines', d, a, b, l);

// ---------- events, all made up ----------
const event = (i, title, place, day, time, about, spot, rules, by_, free, live = true) => add(`insert into public.events (id, title, place, starts_at, about, spot, rules, posted_by, free, source, suggested_by, approved_at) values ('${EVENTS[i]}', ${t(title)}, ${t(place)}, ${at(day, time)}, ${t(about)}, ${t(spot)}, ${t(rules)}, ${t(by_)}, ${free}, 'admin', ${live ? 'null' : `'${by.Kai.id}'`}, ${live ? `'${ago(2 * D)}'` : 'null'})`);
event(0, 'Skate night at the Oval', 'Emera Oval', 1, '19:00', 'Free skate under the lights. Come alone or drag a friend along.', 'Front doors, by the skate counter', 'Bring photo ID to borrow skates', null, true);
event(1, 'Board games in the atrium', 'Killam Library', 2, '18:30', 'Bring a game or play one of ours. No experience needed, only opinions.', 'Tables near the café', null, 'Test Games Club', true);
event(2, 'Winter market morning', 'Halifax Seaport', 5, '10:00', 'Warm bread, local crafts and free samples if you look interested.', 'Main entrance', null, null, true);
event(3, 'Open mic', 'Student Union Building', 6, '20:00', 'Songs, poems and at least one bad magic trick.', 'Second floor', 'Sign up at the door by 7:45', 'Test Music Society', false);
event(4, 'Snow sculpture contest', 'Studley Quad', 9, '13:00', 'Teams of two to four. The tiger is a crowd favourite.', 'In front of the big steps', 'Shovels are provided', null, true);
event(5, 'Trivia for two', 'Grad House', 12, '19:30', 'Pairs only. Phones in the bucket.', 'Back room', '19 and over', 'Test Trivia Team', false);
event(6, 'Sunrise harbour walk', 'Halifax boardwalk', 8, '07:30', 'An easy walk with coffee at the end.', 'By the big wave', null, 'Kai', true, false); // waiting for an admin
for (const [who, i] of [['Maya', 0], ['Maya', 2], ['Theo', 0], ['Ines', 4]]) add(`insert into public.saved_events (user_id, event_id) values ('${by[who].id}', '${EVENTS[i]}')`);

// ---------- the home page form ----------
['Ella yes iphone 19', 'Marcus yes android 21', 'Yuki maybe iphone 20', 'Tom yes other 23', 'Leila yes iphone 18', 'Pete maybe android 22', 'Anya yes iphone 24', 'Omar yes android 20'].forEach((x, i) => { const [n, want, device, age] = x.split(' '); add(`insert into public.interest (email, first_name, want, age, device, confirmed_at, created_at) values ('zz0002${String(i + 1).padStart(2, '0')}@dal.ca', '${n}', '${want}', ${age}, '${device}', ${i % 4 === 3 ? 'null' : `'${ago(i * 300 + 20)}'`}, '${ago(i * 300 + 30)}')`); });
for (const [min, action, target, reason] of [[26 * H, 'verify', 'Maya', 'pose and face match'], [25.8 * H, 'verify', 'Theo', 'pose and face match'], [25 * H, 'approve event', null, 'open to everyone']]) add(`insert into public.admin_log (admin, action, target, reason, at) values ('${by.Alex.id}', '${action}', ${target ? `'${by[target].id}'` : 'null'}, '${reason}', '${ago(min)}')`);
add(`insert into public.not_interested (day, n) values (date '${today}' - 1, 3), (date '${today}' - 2, 2)`);

if (!before) {
  // ---------- matches. Each pair must be one the real matcher allows, with the reasons it would give ----------
  const pair = (x, y, { xYes = null, yYes = null, mutual, ended, released = 5 * H, left = 48 * H - released } = {}) => {
    const p = by[x], q = by[y], s = score(student(p), student(q)), swap = p.id > q.id, id = uid(`match ${x} ${y}`), [a, b, ay, by_] = swap ? [q, p, yYes, xYes] : [p, q, xYes, yYes];
    assert.ok(likes(p, q) && likes(q, p) && s.score >= 0.45 && s.reasons.length, `${x} and ${y} would never be matched (${s.score.toFixed(2)})`);
    add(`insert into public.matches (id, a, b, reasons, released_at, expires_at, a_yes, b_yes, mutual_at, ended_at) values ('${id}', '${a.id}', '${b.id}', ${list(s.reasons)}, '${ago(released)}', '${ago(-left)}', ${ay}, ${by_}, ${mutual ? `'${ago(mutual)}'` : 'null'}, ${ended ? `'${ago(ended)}'` : 'null'})`);
    return id;
  };
  const yes = { xYes: true, yYes: true };
  const MT = pair('Maya', 'Theo', { ...yes, mutual: 4.5 * H }), ME = pair('Maya', 'Elise', { xYes: true }), MJ = pair('Maya', 'Jonah');
  const TA = pair('Theo', 'Amara', { ...yes, mutual: 40 }), NT = pair('Nora', 'Theo', { xYes: true });
  const LS = pair('Liam', 'Sofia', { ...yes, mutual: 4 * H }), LH = pair('Liam', 'Hana', { ...yes, mutual: 4.2 * H, ended: H });
  pair('Owen', 'Zara', { xYes: true, released: 50 * H, left: -2 * H }); // nobody answered in time
  const KI = pair('Kai', 'Ines', { ...yes, released: 72 * H, left: -24 * H, mutual: 70 * H });
  for (const [v, o, n] of [['Maya', 'Theo', 3], ['Theo', 'Maya', 3], ['Maya', 'Elise', 3], ['Theo', 'Amara', 3], ['Amara', 'Theo', 3], ['Nora', 'Theo', 3], ['Theo', 'Nora', 1], ['Liam', 'Sofia', 3], ['Sofia', 'Liam', 3], ['Kai', 'Ines', 3], ['Ines', 'Kai', 3]]) add(`insert into public.prompt_reads (viewer, owner, count) values ('${by[v].id}', '${by[o].id}', ${n})`);

  // ---------- chats, oldest first ----------
  const say = (m, who, min, body, kind = 'text', hearted = false) => add(`insert into public.messages (match_id, sender, kind, body, created_at, hearted) values ('${m}', '${by[who].id}', '${kind}', ${t(body)}, '${ago(min)}', ${hearted})`);
  const plan = (m, who, min, day, time, idea, place, hearted) => add(`insert into public.messages (match_id, sender, kind, body, created_at, hearted) values ('${m}', '${by[who].id}', 'plan', jsonb_build_object('at', to_char((${at(day, time)}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"'), 'idea', ${t(idea)}, 'place', ${t(place)})::text, '${ago(min)}', ${hearted})`);
  const game = (m, name, who, answers) => answers.forEach((a, i) => add(`insert into public.game_answers (match_id, game, round, user_id, answer) values ('${m}', '${name}', ${i}, '${by[who].id}', ${t(a)})`));
  const voiceNote = async (who, file, secs) => `${await put('voice', `${by[who].id}/${uid(`note ${who} ${file}`)}.webm`, readFileSync(new URL(`./seed/${file}.webm`, import.meta.url)), 'audio/webm')} ${secs}`;
  // a wobbly circle, so drawings look like a finger made them
  const ring = (x, y, r, squash = 1) => { const pts = Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2, w = r + Math.sin(i * 2.3) * r * 0.05; return `${Math.round(x + Math.cos(a) * w)} ${Math.round(y + Math.sin(a) * w * squash)}`; }); return `M${pts[0]}L${pts.slice(1).join('L')}`; };
  const tiger = ring(173, 180, 88) + ring(110, 100, 26) + ring(236, 100, 26) + ring(140, 165, 8) + ring(206, 165, 8) + 'M163 195L183 195L173 207L163 195M173 207L160 222L146 216M173 207L186 222L200 216M150 100L156 128M173 94L173 126M196 100L190 128M92 185L60 178M92 200L62 206M254 185L286 178M254 200L284 206M150 268L140 330L118 345M196 268L206 330L232 345M255 250L300 285L292 330L320 330L322 290L300 285';
  const donair = 'M90 150L173 350L256 150M90 150L120 128L150 146L178 122L206 146L232 126L256 150M100 176L246 176M122 228L224 228' + ring(128, 118, 14) + ring(172, 106, 15) + ring(214, 116, 13) + 'M60 90L76 60M173 70L173 36M286 90L270 60';

  say(MT, 'Theo', 268, 'Okay the seagull thing. Which one is actually in charge?');
  say(MT, 'Maya', 265, 'The big one by the Dartmouth terminal. Everyone knows this.', 'text', true);
  say(MT, 'Theo', 264, 'heart-eyes', 'gif');
  say(MT, 'Theo', 250, await voiceNote('Theo', 'voice-1', 9), 'voice');
  say(MT, 'Maya', 246, 'Real mittens. Understood. I own exactly one pair and they do not match');
  say(MT, 'Maya', 240, `track/${SONG.sweater}`, 'song', true);
  say(MT, 'Theo', 236, 'This has been stuck in my head since you put it on your profile');
  game(MT, 'draw', 'Maya', [tiger]); game(MT, 'draw', 'Theo', [donair]); // the second answer puts both drawings in the chat
  add(`update public.messages set created_at = '${ago(205)}' where match_id = '${MT}' and kind = 'drawing'`);
  say(MT, 'Maya', 200, 'Is that a donair or a very sad ice cream');
  say(MT, 'Theo', 198, 'It is art and you will respect it');
  plan(MT, 'Theo', 120, 2, '17:00', 'Ferry at sunset', 'The Halifax ferry terminal', true);
  say(MT, 'Maya', 117, 'Yes! I’ll bring the hot chocolate. You bring the seagull facts');
  say(MT, 'Theo', 12, 'Deal. I have been preparing my whole life');
  say(MT, 'Theo', 10, 'on-my-way', 'gif');

  say(LS, 'Sofia', 210, 'Three salsa steps for one skating lesson. Fair trade?');
  say(LS, 'Liam', 205, 'You are getting robbed. I only know how to fall');
  say(LS, 'Sofia', 203, 'Then we fall in rhythm', 'text', true);
  plan(LS, 'Liam', 60, 1, '19:00', 'Skating at the Oval', 'The front doors of the Oval', false); // Sofia has not said yes
  say(LS, 'Liam', 25, 'No rush. The ice is not going anywhere until March');
  say(LH, 'Liam', 240, 'Did the dog say hi back?'); say(LH, 'Hana', 235, 'It did not. Devastating.');

  say(KI, 'Kai', 69 * H, 'What is the strangest question you have ever been asked?');
  say(KI, 'Ines', 68.8 * H, 'Whether soup is a drink. By you. Just now, probably', 'text', true);
  plan(KI, 'Ines', 60 * H, -1, '18:00', 'Killam coffee', 'The Killam atrium', true);
  say(KI, 'Kai', 14 * H, 'I had a really good time. The bread was excellent and so were you', 'text', true);
  say(KI, 'Ines', 13.5 * H, 'Same again next week? I’ll bring the soup');

  // ---------- games: finished, half finished, and waiting for an answer ----------
  game(MT, 'this', 'Maya', ['0', '1', '1', '0', '0']); game(MT, 'this', 'Theo', ['0', '1', '0', '0', '0']);
  game(MT, 'guess', 'Maya', ['1,2', '0,1', '1,0', '3,1', '0,2']); game(MT, 'guess', 'Theo', ['2,1', '1,0', '0,3', '1,3', '2,0']);
  game(MT, 'truths', 'Maya', ['I have been on the ferry forty times in a day\nI can name every dog on my street\nI once won a pie contest', '0,2']); game(MT, 'truths', 'Theo', ['I built a bike from three broken ones\nI have never seen the ocean\nI am scared of geese', '1,0']);
  game(MT, 'finish', 'Maya', ['If we get lost in the tunnels,', 'and nobody has ever spoken of it again.']); game(MT, 'finish', 'Theo', ['The Killam closed at midnight,', 'we live there now. I call the vending machine.']);
  game(MT, 'flags', 'Maya', ['Red', 'Red', 'Green', 'Red', 'Green', 'Green']); game(MT, 'flags', 'Theo', ['Green', 'Red', 'Green', 'Red', 'Green', 'Red']);
  game(MT, 'hot', 'Maya', ['80', '15']); game(MT, 'hot', 'Theo', ['75', '60', '20']); // Maya's turn
  game(LS, 'this', 'Sofia', ['1', '0']); // Liam's turn
  for (const [who, idea, min] of [['Maya', 'Ferry ride', 190], ['Theo', 'Skating', 188], ['Maya', 'Killam coffee', 186], ['Theo', 'Seaport market', 184], ['Maya', 'Snow fort', 180], ['Theo', 'Board games', 178]]) add(`insert into public.wheel_ideas (match_id, user_id, idea, created_at) values ('${MT}', '${by[who].id}', '${idea}', '${ago(min)}')`);
  add(`insert into public.wheel_spins (match_id, idea, idea_by, spun_by, at) values ('${MT}', 'Ferry ride', '${by.Maya.id}', '${by.Theo.id}', '${ago(130)}')`);

  // ---------- calls, week sharing, how the date went, reports ----------
  const call = (m, who, kind, min, long) => { const id = uid(`call ${m} ${min}`); add(`insert into public.calls (id, match_id, asker, kind, state, created_at, started_at, ended_at) values ('${id}', '${m}', '${by[who].id}', '${kind}', 'ended', '${ago(min)}', ${long ? `'${ago(min - 1)}'` : 'null'}, '${ago(min - 1 - long)}')`); return id; };
  const talk = call(MT, 'Theo', 'video', 175, 14); for (const who of ['Maya', 'Theo']) add(`insert into public.call_notes (call_id, user_id, answer) values ('${talk}', '${by[who].id}', 'more')`);
  call(LS, 'Sofia', 'voice', 50, 0); // Liam missed it
  const sunday = (7 - new Date(today + 'T12:00:00Z').getUTCDay()) % 7, share = (o, v, level) => add(`insert into public.calendar_shares (owner, viewer, level, expires_at) values ('${by[o].id}', '${by[v].id}', '${level}', ${at(sunday, '23:59')})`);
  share('Theo', 'Maya', 'everything'); share('Maya', 'Theo', 'free_times');
  add(`insert into public.date_feedback (match_id, user_id, outcome, note) values ('${KI}', '${by.Ines.id}', 'again', 'The atrium was perfect. Easy to talk, easy to leave.')`);
  add(`insert into public.reports (id, reporter, about, reason, details, message_ids, created_at) select '${uid('report 1')}', '${by.Hana.id}', '${by.Liam.id}', 'Something else', 'Nothing bad happened. This is a made-up report, to test the admin page.', array_agg(id), '${ago(55)}' from public.messages where match_id = '${LH}' and sender = '${by.Liam.id}'`);
  add(`insert into public.reports (id, reporter, about, reason, details, created_at) values ('${uid('report 2')}', '${by.Zara.id}', '${by.Owen.id}', 'Not who they said they were', 'A second made-up report, with no messages attached.', '${ago(3 * H)}')`);

  // ---------- what each person has seen. The triggers rang a bell for every message above, so those go first ----------
  const read = (m, who, unread) => add(`insert into public.chat_reads (match_id, user_id, last_id) select '${m}', '${by[who].id}', max(id) - ${unread} from public.messages where match_id = '${m}'`);
  read(MT, 'Maya', 2); read(MT, 'Theo', 0); read(LS, 'Sofia', 2); read(LS, 'Liam', 0); read(KI, 'Kai', 0); read(KI, 'Ines', 0);
  add(`delete from public.alerts where user_id = any (${list(P.map((p) => p.id), 'uuid[]')})`);
  const alert = (who, kind, m, min, seen) => add(`insert into public.alerts (user_id, kind, match_id, created_at, seen_at, pushed_at) values ('${by[who].id}', '${kind}', ${m ? `'${m}'` : 'null'}, '${ago(min)}', ${seen ? `'${ago(min - 2)}'` : 'null'}, '${ago(min)}')`);
  for (const [who, m] of [['Maya', MT], ['Maya', ME], ['Maya', MJ], ['Theo', MT], ['Theo', TA], ['Theo', NT], ['Liam', LS], ['Sofia', LS], ['Amara', TA], ['Nora', NT], ['Elise', ME], ['Jonah', MJ]]) alert(who, 'match', m, 5 * H, true);
  alert('Maya', 'mutual', MT, 4.5 * H, true); alert('Maya', 'heart', MT, 238, true); alert('Maya', 'plan', MT, 120, true); alert('Maya', 'events', null, 90, true); alert('Maya', 'game', MT, 30, false); alert('Maya', 'message', MT, 10, false);
  alert('Theo', 'mutual', TA, 40, false); alert('Amara', 'mutual', TA, 40, false); alert('Liam', 'call', LS, 50, false); alert('Liam', 'game', LS, 45, false); alert('Sofia', 'plan', LS, 60, false); alert('Sofia', 'message', LS, 25, false);
}
sql(out + 'commit;');

// ---------- look at it the way the app does ----------
const ids = list(P.map((p) => p.id), 'uuid[]'), n = JSON.parse(sql(`select jsonb_build_object('people', (select count(*) from public.profiles where id = any (${ids})), 'photos', (select count(*) from public.photos where user_id = any (${ids})), 'missing', (select count(*) from public.photos p where user_id = any (${ids}) and (not exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = p.path) or not exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = replace(p.path, '-l.jpg', '-s.jpg')) or not exists (select 1 from storage.objects o where o.bucket_id = 'blurs' and o.name = p.blur_path))),
  'matches', (select count(*) from public.matches where a = any (${ids})), 'messages', (select count(*) from public.messages where sender = any (${ids})), 'other', (select count(*) from public.matches where released_at is not null and not a = any (${ids})))`));
assert.equal(n.people, 26); assert.equal(n.photos, 75); assert.equal(n.missing, 0);
console.log(`Ready: ${n.people} people, ${n.photos} photos, ${n.matches} matches, ${n.messages} messages. Password for everyone: a long made up sentence\n`);
const who = before ? [['Maya', 'waiting for match day'], ['Dev', 'half way through signing up'], ['Alex', 'admin: practise the match run at /admin']] : [['Maya', 'three matches: a full chat, one waiting on them, one new'], ['Theo', 'the other side of that chat, and a brand new one'], ['Liam', 'a missed call and a game waiting'], ['Sofia', 'a date to say yes to, and someone blocked'], ['Kai', 'the day after a date'], ['Owen', 'a match that ran out'], ['Noah', 'no match'], ['Ravi', 'paused'], ['Dev', 'half way through signing up'], ['Alex', 'admin: selfies, reports and an event waiting at /admin']];
for (const [name, note] of who) console.log(`  ${by[name].email}  ${name.padEnd(6)} ${note}`);
if (before && n.other) console.log(`\n${n.other} match from another test is already out, so /admin will refuse a new match run until it is deleted.`);
