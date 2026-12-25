// Match morning, pretend version. Made-up students open the app, see their matches, and start chatting.
// ONLY against your TEST project, never the real one.
//   1. In the test project run schema.sql, scale.sql, then load-test/seed.sql
//   2. API_URL=https://xxx.supabase.co/rest/v1 API_KEY=<publishable key> JWT_SECRET=<test project's JWT secret> STUDENTS=2000 SPREAD=30 node match-morning.mjs
// STUDENTS = how many open the app, SPREAD = over how many seconds.   ATTACKERS = people asking for every message at once.
import crypto from 'node:crypto'; import http from 'node:http'; import https from 'node:https';
const { API_URL = 'http://127.0.0.1:3002', API_KEY = '', JWT_SECRET, STUDENTS = 2000, SPREAD = 30, ATTACKERS = 0, POOL = 20000, CALLS_AT_ONCE = 1000 } = process.env;
if (!JWT_SECRET) throw new Error('Set JWT_SECRET (test project only)');
const base = new URL(API_URL.replace(/\/$/, '') + '/'), lib = base.protocol === 'https:' ? https : http, agent = new lib.Agent({ keepAlive: true, maxSockets: +CALLS_AT_ONCE });
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
const token = (sub) => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub, role: 'authenticated', aal: 'aal1', exp: Math.floor(Date.now() / 1000) + 3600 }); return h + '.' + crypto.createHmac('sha256', JWT_SECRET).update(h).digest('base64url'); };
const uid = (n) => crypto.createHash('md5').update('s' + n).digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
const times = {}, errors = {}; let done = 0;
const call = (jwt, name, method, path, body) => new Promise((ok) => {
  const t = performance.now(), fin = (status, text) => { (times[name] ??= []).push(performance.now() - t); if (status >= 400 || !status) errors[`${name}: ${status} ${text.slice(0, 80)}`] = (errors[`${name}: ${status} ${text.slice(0, 80)}`] || 0) + 1; ok(status < 400 && status && text ? JSON.parse(text) : null); };
  const r = lib.request(new URL(path, base), { method, agent, timeout: 60000, headers: { Authorization: 'Bearer ' + jwt, ...(API_KEY && { apikey: API_KEY }), ...(body && { 'Content-Type': 'application/json' }) } }, (res) => { let s = ''; res.on('data', (c) => (s += c)); res.on('end', () => fin(res.statusCode, s)); });
  r.on('timeout', () => r.destroy(new Error('no answer in 60 s'))); r.on('error', (e) => fin(0, e.message)); r.end(body && JSON.stringify(body));
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function student(n) {
  const me = uid(n), jwt = token(me);
  const matches = (await call(jwt, 'my matches', 'POST', 'rpc/my_matches', {})) || [], ids = matches.map((m) => m.other).join(',');
  if (ids) await Promise.all([call(jwt, 'their profiles', 'GET', `profiles?select=id,first_name,faculty,year,verified&id=in.(${ids})`), call(jwt, 'their prompts', 'GET', `prompts?select=user_id,slot,question,answer&user_id=in.(${ids})`)]);
  await call(jwt, 'events', 'GET', 'events?select=id,title,place,starts_at&starts_at=gt.now&order=starts_at&limit=30');
  await wait(2000 + Math.random() * 3000);
  const open = matches.find((m) => m.mutual);
  if (open) {
    await call(jwt, 'open a chat', 'GET', `messages?select=id,sender,kind,body,created_at&match_id=eq.${open.id}&order=id.desc&limit=50`);
    for (let i = 0; i < 3; i++) { await wait(1500 + Math.random() * 3000); await call(jwt, 'send a message', 'POST', 'messages', { match_id: open.id, sender: me, kind: 'text', body: 'hi from the load test' }); }
  }
  done++;
}
let stop = false;
const attacker = async (n) => { const jwt = token(uid(n)); while (!stop) { await call(jwt, 'ATTACK', 'GET', 'messages?select=id&body=eq.nothing'); await wait(50); } };
const start = performance.now(), pick = () => 1 + Math.floor(Math.random() * POOL);
for (let i = 0; i < ATTACKERS; i++) attacker(pick());
await wait(ATTACKERS ? 1000 : 0);
await Promise.all(Array.from({ length: +STUDENTS }, async () => { await wait(Math.random() * SPREAD * 1000); await student(pick()); }));
stop = true;
const p = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))].toFixed(0).padStart(7), all = Object.entries(times).filter(([k]) => k !== 'ATTACK');
console.log(`${done} students over ${SPREAD} s, ${ATTACKERS} attackers. ${all.reduce((s, [, a]) => s + a.length, 0)} calls in ${((performance.now() - start) / 1000).toFixed(0)} s\n`);
console.log('milliseconds'.padEnd(18), '  calls    half     95%     99%   worst');
for (const [k, a] of Object.entries(times)) { a.sort((x, y) => x - y); console.log(k.padEnd(18), String(a.length).padStart(7), p(a, .5), p(a, .95), p(a, .99), p(a, 1)); }
console.log(Object.keys(errors).length ? '\nErrors:' : '\nNo errors.', Object.keys(errors).length ? errors : ''); process.exit(Object.keys(errors).some((k) => !k.startsWith('ATTACK')) ? 1 : 0);
