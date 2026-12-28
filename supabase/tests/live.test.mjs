// The whole journey against the LOCAL Supabase: npx supabase start, then `node live.test.mjs`.
// Uses only made-up people and deletes them at the end. Refuses to run anywhere else.
import { execSync } from 'node:child_process';
import { createPrivateKey, randomUUID, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(execSync('npx -y supabase status -o env', { cwd: new URL('../..', import.meta.url), encoding: 'utf8' })
  .split('\n').map((l) => l.match(/^(\w+)="?(.*?)"?\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
assert.match(env.API_URL, /^http:\/\/(127\.0\.0\.1|localhost):/, 'local only');
const client = (key = env.PUBLISHABLE_KEY) => createClient(env.API_URL, key, { auth: { persistSession: false } });
const root = client(env.SECRET_KEY);
const ok = (r, what) => { assert.equal(r.error, null, `${what}: ${r.error?.message}`); return r.data; };
const step = (name) => console.log('ok  ', name);
const made = [];

const sql = (q) => execSync('docker exec -i supabase_db_Hello-Tiger psql -U postgres -v ON_ERROR_STOP=1 -tA', { input: q, encoding: 'utf8' }).trim().split('\n')[0];
// a login key like the one web/lib/login.ts gives. That server has its own test
const jwk = [JSON.parse(readFileSync(new URL('../signing_keys.json', import.meta.url), 'utf8'))].flat()[0], b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const key = (sub, aal = 'aal1') => {
  const body = b64({ alg: 'ES256', typ: 'JWT', kid: jwk.kid }) + '.' + b64({ aud: 'authenticated', role: 'authenticated', sub, aal, session_id: randomUUID(), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 900 });
  return body + '.' + sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }).toString('base64url');
};
const as = (id, aal) => createClient(env.API_URL, env.PUBLISHABLE_KEY, { accessToken: async () => key(id, aal) });

async function student(email, gender, wants) {
  const id = sql(`insert into login.accounts (email) values ('${email}') returning id`), db = as(id);
  made.push(id);
  ok(await db.from('profiles').upsert({ id, first_name: 'Test', faculty: 'Arts', year: '2nd' }, { ignoreDuplicates: true }), 'profile');
  ok(await db.from('private_details').insert({ user_id: id, birth_date: '2000-01-01', adult_confirmed_at: new Date().toISOString() }), 'age');
  ok(await db.from('private_details').update({ gender, wants, hoping_for: 'Something real', free_slots: [1, 2] }).eq('user_id', id), 'prefs');
  ok(await db.from('answers').upsert({ user_id: id, question_id: 1, value: 1 }), 'quiz');
  ok(await db.from('prompts').upsert([1, 2, 3].map((slot) => ({ user_id: id, slot, question: 'Q', answer: 'A' }))), 'prompts');
  const jpg = Buffer.from('ffd8ffd9', 'hex'), path = `${id}/a.jpg`, blur_path = `${id}/b.jpg`;
  ok(await db.storage.from('photos').upload(path, jpg, { contentType: 'image/jpeg' }), 'photo upload');
  ok(await db.storage.from('blurs').upload(blur_path, jpg, { contentType: 'image/jpeg' }), 'blur upload');
  ok(await db.storage.from('selfies').upload(`${id}/s.jpg`, jpg, { contentType: 'image/jpeg' }), 'selfie upload');
  ok(await db.from('photos').upsert({ user_id: id, slot: 1, path, blur_path }), 'photo row');
  ok(await db.from('verifications').insert({ user_id: id, path: `${id}/s.jpg`, pose: 'Thumbs up' }), 'verification');
  return { db, id, path, blur_path };
}

// it releases matches and clears them at the end, so never run over ones you're using
assert.equal(ok(await root.from('matches').select('id'), 'matches').length, 0, 'There are matches in the local database already. Run `npx supabase db reset` first if you can lose them.');

const tag = () => 'zz' + String(Math.floor(Math.random() * 1e6)).padStart(6, '0') + '@dal.ca';
try {
  assert.throws(() => execSync('docker exec -i supabase_db_Hello-Tiger psql -U postgres -v ON_ERROR_STOP=1', { input: `insert into login.accounts (email) values ('someone@gmail.com')`, stdio: 'pipe' }));
  assert.ok((await client().auth.signUp({ email: tag(), password: 'a long made up sentence' })).error);
  step('a non-Dal email is refused, and Supabase’s own sign-up is off');
  const a = await student(tag(), 'Woman', ['Men']), b = await student(tag(), 'Man', ['Women']), boss = await student(tag(), 'Man', ['Men']);
  step('two students and an admin joined and filled in profiles');

  assert.ok((await b.db.storage.from('photos').createSignedUrl(a.path, 60)).error);
  assert.ok((await b.db.storage.from('blurs').createSignedUrl(a.blur_path, 60)).error);
  step('before a match, another student gets no files');

  execSync(`docker exec -i supabase_db_Hello-Tiger psql -U postgres -v ON_ERROR_STOP=1 -c "insert into public.admins values ('${boss.id}')"`);
  assert.ok((await boss.db.rpc('admin_stats')).error);
  boss.db = as(boss.id, 'aal2');
  ok(await boss.db.rpc('admin_stats'), 'stats');
  step('admin needs two-step login');

  const selfies = ok(await boss.db.rpc('admin_selfies'), 'selfies');
  assert.ok(selfies.some((s) => s.user_id === a.id));
  ok(await boss.db.storage.from('selfies').createSignedUrl(`${a.id}/s.jpg`, 60), 'admin sees selfie');
  for (const s of [a, b]) ok(await boss.db.rpc('admin_verify', { who: s.id, ok: true, reason: 'test' }), 'verify');
  ok(await boss.db.storage.from('selfies').remove([`${a.id}/s.jpg`]), 'admin deletes selfie');
  step('admin checks and deletes selfies');

  const input = ok(await boss.db.rpc('admin_match_input'), 'match input');
  assert.ok(input.students.some((s) => s.id === a.id) && !input.students.some((s) => s.id === boss.id), 'verified only');
  const pair = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
  ok(await boss.db.rpc('admin_save_matches', { pairs: [{ a: pair[0], b: pair[1], reasons: ['test'] }], reason: 'test' }), 'save');
  assert.equal(ok(await a.db.rpc('my_matches'), 'hidden').length, 0);
  ok(await boss.db.rpc('admin_release', { reason: 'test' }), 'release');
  const mid = ok(await a.db.rpc('my_matches'), 'mine')[0].id;
  step('matches stay hidden until released by hand');

  assert.ok((await b.db.storage.from('blurs').createSignedUrl(a.blur_path, 60)).error);
  const waiting = ok(await boss.db.rpc('admin_photos'), 'photos').find((p) => p.user_id === a.id);
  ok(await boss.db.rpc('admin_photo', { who: a.id, n: waiting.slot, file: waiting.path, ok: true, seen: waiting.seen, reason: 'test' }), 'okay');
  step('a match sees no photo until an admin says okay');

  ok(await b.db.storage.from('blurs').createSignedUrl(a.blur_path, 60), 'blur');
  assert.ok((await b.db.storage.from('photos').createSignedUrl(a.path, 60)).error);
  ok(await b.db.rpc('read_prompt', { who: a.id, n: 3 }), 'read');
  ok(await b.db.storage.from('photos').createSignedUrl(a.path, 60), 'clear photo');
  step('blur first, clear photo after reading the prompts');

  let heard;
  const got = new Promise((resolve, reject) => { heard = resolve; setTimeout(() => reject(new Error('no live message')), 30000); });
  ok(await a.db.rpc('respond', { mid, yes: true }), 'yes a');
  assert.equal(ok(await b.db.rpc('respond', { mid, yes: true }), 'yes b'), true);
  await b.db.realtime.setAuth();
  await new Promise((resolve, reject) => b.db.channel(`user:${b.id}`, { config: { private: true } }).on('broadcast', { event: '*' }, (p) => { const text = JSON.stringify(p); if (text.includes('"hello"')) heard('hello'); }).subscribe((s) => s === 'SUBSCRIBED' ? resolve() : s === 'CHANNEL_ERROR' && reject(new Error('live refused'))));
  await assert.rejects(new Promise((resolve, reject) => { const x = as(boss.id); x.realtime.setAuth().then(() => x.channel(`user:${b.id}`, { config: { private: true } }).subscribe((s) => s === 'SUBSCRIBED' ? resolve() : s === 'CHANNEL_ERROR' && reject(new Error('refused')))); }), 'nobody can listen to someone else');
  ok(await a.db.from('messages').insert({ match_id: mid, sender: a.id, kind: 'text', body: 'hello' }), 'send');
  assert.equal(await got, 'hello');
  await b.db.removeAllChannels();
  step('mutual match can chat, and messages arrive live');

  ok(await b.db.rpc('block_user', { who: a.id }), 'block');
  assert.ok((await b.db.storage.from('photos').createSignedUrl(a.path, 60)).error);
  assert.equal(ok(await a.db.from('messages').select('id'), 'msgs').length, 0);
  step('blocking cuts photos and chat');

  ok(await a.db.storage.from('photos').remove([a.path]), 'remove own file');
  ok(await root.rpc('login_delete', { p_account: a.id }), 'delete me');
  assert.equal(ok(await root.from('profiles').select('id').eq('id', a.id), 'gone').length, 0);
  step('a student can delete their files and account');
  console.log('\nThe whole journey works.');
} finally {
  for (const id of made) {
    for (const bucket of ['photos', 'blurs', 'selfies']) await root.storage.from(bucket).remove([`${id}/a.jpg`, `${id}/b.jpg`, `${id}/s.jpg`]);
    sql(`delete from login.accounts where id = '${id}'; select 1`);
  }
  execSync(`docker exec -i supabase_db_Hello-Tiger psql -U postgres -c "delete from public.matches; alter table public.admin_log disable trigger final; delete from public.admin_log; alter table public.admin_log enable trigger final"`);
}
process.exit(0);
