// Opens each list with 5 rows and with 50, using the app's own loaders. Both must ask the server the same number of times.
// Needs npx supabase start, and npm install in app/. Then `node lists.test.mjs`. Uses only made-up people and deletes them at the end.
import { execSync } from 'node:child_process';
import { createPrivateKey, randomUUID, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(execSync('npx -y supabase status -o env', { cwd: new URL('../..', import.meta.url), encoding: 'utf8' })
  .split('\n').map((l) => l.match(/^(\w+)="?(.*?)"?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
assert.match(env.API_URL, /^http:\/\/(127\.0\.0\.1|localhost):/, 'local only');
const root = createClient(env.API_URL, env.SECRET_KEY, { auth: { persistSession: false } });
const sql = (q) => execSync('docker exec -i supabase_db_Hello-Tiger psql -U postgres -v ON_ERROR_STOP=1 -qtA', { input: q, encoding: 'utf8' }).trim().split('\n');
const jwk = [JSON.parse(readFileSync(new URL('../signing_keys.json', import.meta.url), 'utf8'))].flat()[0], b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const key = (sub, aal = 'aal1') => {
  const body = b64({ alg: 'ES256', typ: 'JWT', kid: jwk.kid }) + '.' + b64({ aud: 'authenticated', role: 'authenticated', sub, aal, session_id: randomUUID(), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 900 });
  return body + '.' + sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }).toString('base64url');
};

// ---------- the app's real files, with stand-ins for the phone and the login ----------
const app = new URL('../../app/src/', import.meta.url).href;
const STAND_IN = /^(react-native|expo-|\.\/(cache|login|api)$)/;
registerHooks({
  resolve(name, from, next) {
    if (from.parentURL?.startsWith(app) && STAND_IN.test(name)) return { url: 'stand-in:' + name, shortCircuit: true };
    if (name.startsWith('@/')) return next(app + name.slice(2) + '.ts', from);
    if (from.parentURL?.startsWith(app) && name.startsWith('.')) return next(name + '.ts', from);
    return next(name, from);
  },
  load: (url, from, next) => (url.startsWith('stand-in:') ? { format: 'module', shortCircuit: true, source: 'export const cache = {}, AppState = {}, ImageManipulator = {}, SaveFormat = {}, randomUUID = 0, getAccess = () => globalThis.access, ring = () => {};' } : next(url, from)),
});
Object.assign(process.env, { EXPO_PUBLIC_SUPABASE_URL: env.API_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY });
let asked = 0;
const real = globalThis.fetch;
globalThis.fetch = (...a) => { asked++; return real(...a); };
const { loadMatches, loadPerson, loadChats, loadTurns, loadEvents } = await import(app + 'lib/data.ts'), { link } = await import(app + 'lib/files.ts'), { loadMessages } = await import(app + 'lib/chat.ts');
const { loadReports } = await import(new URL('../../web/lib/reports.ts', import.meta.url).href);

const made = [], jpg = Buffer.from('ffd8ffd9', 'hex'), NOTE = '11111111-1111-4111-8111-111111111111.m4a';
const list = (ids) => ids.map((x) => `'${x}'`).join();
try {
  const base = Math.floor(Math.random() * 9e5);
  made.push(...sql(`insert into login.accounts (email) select 'zx' || lpad((${base} + i)::text, 6, '0') || '@dal.ca' from generate_series(0, 52) i returning id`));
  const [few, many, boss, ...others] = made;
  sql(`insert into profiles (id, first_name, faculty, year) select id, 'Test', 'Arts', '2nd' from unnest(array[${list(made)}]::uuid[]) id on conflict (id) do nothing;
    insert into admins values ('${boss}');
    insert into prompts (user_id, slot, question, answer) select id, s, 'Q', 'A' || s from unnest(array[${list(others)}]::uuid[]) id, generate_series(1, 3) s;
    insert into photos (user_id, slot, path, blur_path, okayed_at) select id, 1, id || '/a.jpg', id || '/b.jpg', now() + interval '1 hour' from unnest(array[${list(others)}]::uuid[]) id;`);
  // the same people for both students: `few` matched the first 5, `many` all 50. Every second person's prompts have been read
  for (const [me, them] of [[few, others.slice(0, 5)], [many, others]]) sql(`create temp table t as select id, i from unnest(array[${list(them)}]::uuid[]) with ordinality x(id, i);
    insert into matches (a, b, released_at, expires_at, a_yes, b_yes, mutual_at) select least(id, '${me}'), greatest(id, '${me}'), now(), now() + interval '1 day', true, true, now() from t;
    insert into prompt_reads select '${me}', id, 3 from t where i % 2 = 0;
    insert into messages (match_id, sender, kind, body) select m.id, t.id, 'voice', t.id || '/${NOTE} 8' from t join matches m on m.a = least(t.id, '${me}') and m.b = greatest(t.id, '${me}');
    insert into messages (match_id, sender, kind, body, created_at) select (select id from matches where '${me}' in (a, b) order by id limit 1), '${me}', 'text', 'hi', now() - interval '1 minute' from generate_series(2, ${them.length});
    insert into game_answers select m.id, 'flags', 0, t.id, 'red' from t join matches m on m.a = least(t.id, '${me}') and m.b = greatest(t.id, '${me}');`);
  for (const id of others) for (const [bucket, name, contentType] of [['photos', 'a.jpg', 'image/jpeg'], ['blurs', 'b.jpg', 'image/jpeg'], ['voice', NOTE, 'audio/m4a']]) assert.equal((await root.storage.from(bucket).upload(`${id}/${name}`, jpg, { contentType })).error, null);
  const more = (from, to) => sql(`insert into events (title, place, starts_at, approved_at) select 'zx test ' || i, 'Oval', now() - interval '170 minutes' + i * interval '1 second', now() from generate_series(${from}, ${to}) i;
    insert into reports (reporter, about, reason, message_ids) select m.sender, '${few}', 'test', array[m.id] from messages m where m.kind = 'voice' and m.sender in (${list(others.slice(from - 1, to))}) and m.match_id in (select id from matches where '${many}' in (a, b));`);

  const photo = (p) => link(p.read >= p.prompts.length ? 'photos' : 'blurs', p.read >= p.prompts.length ? p.photos[0].path : p.photos[0].blur_path);
  const faces = async (rows) => { const people = await Promise.all(rows.map((m) => loadPerson(m.other))); assert.ok(people.every((p) => p.prompts.map((x) => x.slot).join() === '1,2,3')); return Promise.all(people.map(photo)); };
  const LISTS = {
    'matches, with names and photos': async (n) => { const { matches } = await loadMatches(); assert.equal(matches.length, n); assert.ok((await faces(matches)).every(Boolean)); },
    'chat list, with last message, photos and whose turn': async (n) => {
      const [{ matches }, chats, turns] = await Promise.all([loadMatches(), loadChats(), loadTurns()]);
      assert.ok(matches.every((m) => chats.some((x) => x.match_id === m.id && x.body)));
      assert.equal(turns.filter((t) => t.game === 'flags' && matches.some((m) => m.id === t.match_id)).length, n); assert.ok((await faces(matches)).every(Boolean));
    },
    'one chat': async (n, me) => { const id = sql(`select id from matches where '${me}' in (a, b) order by id limit 1`)[0]; assert.equal((await loadMessages(id)).length, n); },
    'events': async (n) => assert.equal((await loadEvents()).filter((e) => e.title.startsWith('zx test')).length, n),
    'admin reports, with voice notes': async (n) => {
      const mine = (await loadReports(createClient(env.API_URL, env.PUBLISHABLE_KEY, { accessToken: async () => key(boss, 'aal2') }))).filter((r) => r.reason === 'test');
      assert.equal(mine.length, n); assert.ok(mine.every((r) => r.messages[0].url));
    },
  };
  const counts = {};
  for (const [me, n, from] of [[few, 5, 1], [many, 50, 6]]) {
    more(from, n); globalThis.access = key(me);
    for (const [name, open] of Object.entries(LISTS)) { asked = 0; await open(n, me); (counts[name] ??= []).push(asked); }
  }
  for (const [name, [a, b]] of Object.entries(counts)) { assert.equal(a, b, `${name}: ${a} requests for 5 rows, ${b} for 50`); console.log('ok  ', `${name}: ${a} requests for 5 rows and for 50`); }

  // asking together must not open anything asking alone would not
  const hidden = await Promise.all([link('photos', `${others[0]}/a.jpg`), link('photos', `${others[1]}/a.jpg`)]);
  assert.ok(!hidden[0] && hidden[1]);
  globalThis.access = key(few);
  assert.equal(await link('blurs', `${others[20]}/b.jpg`), null);
  assert.deepEqual(await loadPerson(others[20]), { prompts: [], photos: [], read: 0, songs: [] });
  console.log('ok  ', 'asking together still hides unread photos and strangers');
  console.log('\nNo list asks more when it grows.');
} finally {
  for (const [bucket, name] of [['photos', 'a.jpg'], ['blurs', 'b.jpg'], ['voice', NOTE]]) if (made.length) await root.storage.from(bucket).remove(made.map((id) => `${id}/${name}`));
  if (made.length) sql(`delete from events where title like 'zx test%'; delete from reports where reporter in (${list(made)}); delete from admins where user_id in (${list(made)}); delete from login.accounts where id in (${list(made)})`);
}
process.exit(0);
