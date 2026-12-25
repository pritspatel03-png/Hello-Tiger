// Attacks the login the way a stranger would, through the real server code, the real web API and a real database.
// Only on an EMPTY LOCAL database: it deletes accounts. LOGIN.md has the exact command.
// Needs: DB_URL (PostgREST or your TEST project's /rest/v1), DB_KEY, SIGNING_KEY (JWK), PSQL (a command that runs SQL on that database)
import { execFileSync } from 'node:child_process';
import { makeLogin, totp } from '../../web/lib/login.ts';
const { DB_URL, DB_KEY, SIGNING_KEY, PSQL } = process.env, site = 'https://hellotiger.test', mail = [];
const sql = (q) => execFileSync(PSQL.split(' ')[0], [...PSQL.split(' ').slice(1), '-c', q]).toString().trim();
const login = makeLogin({ dbUrl: DB_URL, dbKey: DB_KEY, signingKey: JSON.parse(SIGNING_KEY), codeKey: 'k'.repeat(44), lockKey: Buffer.alloc(32, 7).toString('base64'), site, ip: (r) => r.headers.get('x-ip') ?? '1.1.1.1',
  send: async (m) => { mail.push(m); }, isHuman: async (t) => t === 'yes', isLeaked: async (p) => p === 'password123' });
const go = async (action, body = {}, { token, client = 'phone', headers = {} } = {}) => { const r = await login(new Request('https://x/api/login/' + action, { method: 'POST', body: JSON.stringify(body), headers: { ...(client && { 'x-client': client }), ...(token && { authorization: 'Bearer ' + token }), ...headers } }), action); return { status: r.status, cookie: r.headers.get('set-cookie'), cache: r.headers.get('cache-control'), ...(await r.json()) }; };
const last = (to) => mail.filter((m) => m.to === to).at(-1), later = (e) => sql(`update login.codes set created_at = created_at - interval '16 minutes' where email = '${e}'`), wrong = (c) => String((+c + 1) % 1e6).padStart(6, '0');
let bad = 0, n = 0; const check = (name, ok) => { n++; console.log(ok ? 'ok  ' : 'FAIL', name); if (!ok) bad++; };
const ana = 'ab100001@dal.ca', ben = 'ab100002@dal.ca', ghost = 'zz999999@dal.ca', pw = 'snow fort at noon', human = 'yes';
const rest = (path, token) => fetch(DB_URL + path, { headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(process.env.PUBLIC_KEY && { apikey: process.env.PUBLIC_KEY }) }, method: path.startsWith('/rpc') ? 'POST' : 'GET', body: path.startsWith('/rpc') ? '{}' : undefined });

check('only a Dal email', (await go('signup', { email: 'me@gmail.com', password: pw, human })).status === 400 && (await go('signup', { email: 'ab100001@dal.ca.evil.com', password: pw, human })).status === 400);
check('a bot is stopped before any email goes out', (await go('signup', { email: ana, password: pw })).status === 400 && mail.length === 0);
check('short and leaked passwords are refused', (await go('signup', { email: ana, password: 'short', human })).status === 400 && (await go('signup', { email: ana, password: 'password123', human })).status === 400);
await go('signup', { email: 'AB100001@DAL.CA ', password: pw, human });
check('no account exists until the code is typed', sql('select count(*) from login.accounts') === '0');
check('a wrong code is refused', (await go('signup-check', { email: ana, code: wrong(last(ana).code) })).status === 400);
let a = await go('signup-check', { email: ana, code: last(ana).code });
check('the right code logs in', a.status === 200 && !!a.access && !!a.refresh && a.cache === 'no-store');
check('a code works once', (await go('signup-check', { email: ana, code: last(ana).code })).status === 400);
check('password is stored scrambled, codes too', /^scrypt\$/.test(sql(`select pass_hash from login.accounts`)) && !sql('select string_agg(code_hash, $$ $$) from login.codes').includes(last(ana).code));
check('the database accepts our token and knows who it is', (await rest('/profiles?select=id', a.access)).status === 200);
{ const [h, p, s] = a.access.split('.'), c = JSON.parse(Buffer.from(p, 'base64url')); const f = [h, Buffer.from(JSON.stringify({ ...c, aal: 'aal2', role: 'service_role' })).toString('base64url'), s].join('.'), none = Buffer.from('{"alg":"none"}').toString('base64url') + '.' + p + '.';
  check('a changed or unsigned token is refused everywhere', (await rest('/profiles?select=id', f)).status === 401 && (await rest('/profiles?select=id', none)).status === 401 && (await go('devices', {}, { token: f })).status === 401 && (await go('devices', {}, { token: none })).status === 401); }
check('a student cannot call the login functions directly', (await rest('/rpc/login_tidy', a.access)).status >= 400 && (await rest('/accounts', a.access)).status === 404);

// signing up with someone else's email must not change their password or say it exists
later(ana); const s1 = await go('signup', { email: ana, password: 'attackers own one', human }), s2 = await go('signup', { email: ben, password: pw, human });
check('sign up says the same for a taken email', JSON.stringify([s1.status, s1.sent]) === JSON.stringify([s2.status, s2.sent]) && last(ana).kind === 'known');
await go('signup-check', { email: ana, code: last(ana).code });
check('and never changes the real password', (await go('password', { email: ana, password: 'attackers own one' })).status === 400 && (await go('password', { email: ana, password: pw })).status === 200);
const b = await go('signup-check', { email: ben, code: last(ben).code });

const sent = mail.length, f1 = await go('forgot', { email: ghost, human }), g1 = await go('code', { email: ghost, human });
check('forgot and code say the same for an unknown email, and send nothing', f1.sent && g1.sent && mail.length === sent);
const w1 = await go('password', { email: ghost, password: pw }), w2 = await go('password', { email: ben, password: 'not this one ok' });
check('unknown email and wrong password read the same', w1.status === w2.status && w1.error === w2.error);
await go('password', { email: ben, password: pw });
const clock = async (e) => { const t = []; for (let i = 0; i < 12; i++) { sql(`update login.accounts set wrong_tries = 0, paused_until = null`); const s = performance.now(); await go('password', { email: e, password: 'not this one ok' }); t.push(performance.now() - s); } return t.sort((x, y) => x - y)[6]; };
const t1 = await clock(ghost), t2 = await clock(ben); console.log(`      unknown email ${t1.toFixed(0)} ms, real email ${t2.toFixed(0)} ms`);
check('and take about the same time', Math.abs(t1 - t2) / t2 < 0.15);

later(ben); await go('code', { email: ben, human }); let code = last(ben).code;
for (let i = 0; i < 5; i++) await go('code-check', { email: ben, code: wrong(code) });
check('five wrong codes kill the code', (await go('code-check', { email: ben, code })).status === 400);
later(ben); await go('code', { email: ben, human }); code = last(ben).code;
const many = await Promise.all(Array.from({ length: 60 }, (_, i) => go('code-check', { email: ben, code: String((+code + 1 + i) % 1e6).padStart(6, '0') })));
check('60 guesses at once still get only five', many.every((r) => r.status === 400) && sql(`select tries from login.codes where email = '${ben}' order by id desc limit 1`) === '5');
later(ben); await go('code', { email: ben, human }); code = last(ben).code; sql(`update login.codes set expires_at = now() - interval '1 second' where email = '${ben}'`);
check('an old code is refused', (await go('code-check', { email: ben, code })).status === 400);
check('a login code cannot reset a password', (await go('forgot-check', { email: ben, code })).status === 400);
later(ben); const flood = await Promise.all(Array.from({ length: 12 }, () => go('code', { email: ben, human })));
check('12 code requests at once send three', flood.filter((r) => r.sent).length === 3 && flood.filter((r) => r.status === 429).length === 9);

sql(`update login.accounts set wrong_tries = 0, paused_until = null`);
const guess = await Promise.all(Array.from({ length: 12 }, (_, i) => go('password', { email: ben, password: 'guess number ' + i })));
check('a burst of wrong passwords pauses password login', guess.every((r) => r.status === 400) && (await go('password', { email: ben, password: pw })).status === 400);
code = last(ben).code; check('but a code still works, so nobody can lock you out', (await go('code-check', { email: ben, code })).status === 200);
sql(`update login.accounts set paused_until = now() - interval '1 second' where email = '${ben}'`);
check('and the password works again after the pause', (await go('password', { email: ben, password: pw })).status === 200);

a = await go('password', { email: ana, password: pw }); const old = a.refresh; let r1 = await go('refresh', { refresh: old });
check('refresh gives new keys', r1.status === 200 && r1.refresh !== old);
check('a reply lost on bad Wi-Fi can be asked for again', (await go('refresh', { refresh: old })).status === 200);
sql(`update login.refresh set used_at = used_at - interval '1 minute' where used_at is not null`);
check('a stolen old key ends the session for the thief and the owner', (await go('refresh', { refresh: old })).status === 401 && (await go('refresh', { refresh: r1.refresh })).status === 401);

const p1 = await go('password', { email: ana, password: pw, device: 'iPhone 17' }), p2 = await go('password', { email: ana, password: pw, device: 'Laptop' });
later(ana); await go('forgot', { email: ana, human }); const { ticket } = await go('forgot-check', { email: ana, code: last(ana).code }), fresh = await go('forgot-finish', { ticket, password: 'ferry ride at dusk' });
check('a new password logs out every other device', fresh.status === 200 && (await go('refresh', { refresh: p1.refresh })).status === 401 && (await go('refresh', { refresh: p2.refresh })).status === 401 && (await go('devices', {}, { token: p1.access })).status === 401 && last(ana).kind === 'changed');
check('the reset ticket works once, and the old password is dead', (await go('forgot-finish', { ticket, password: 'another good one' })).status === 400 && (await go('password', { email: ana, password: pw })).status === 400);
const mine = await go('devices', {}, { token: fresh.access });
check('devices lists only mine', mine.devices.length === 1 && mine.here === mine.devices[0].id);
await go('device-end', { id: mine.here }, { token: b.access });
check('you cannot log out someone else', (await go('devices', {}, { token: fresh.access })).status === 200);

const wb = await go('password', { email: ana, password: 'ferry ride at dusk' }, { client: null, headers: { origin: site } });
check('on the web the long key is a locked cookie, never in the page', wb.status === 200 && !wb.refresh && /HttpOnly; Secure; SameSite=Strict/.test(wb.cookie));
const jar = { cookie: wb.cookie.split(';')[0] };
check('another website cannot use that cookie', (await go('refresh', {}, { client: null, headers: { ...jar, origin: 'https://evil.test' } })).status === 403 && (await go('refresh', {}, { client: null, headers: jar })).status === 403 && (await go('refresh', {}, { client: null, headers: { ...jar, origin: site } })).status === 200);
check('nor by pretending to be the phone app', (await go('refresh', {}, { client: 'phone', headers: { ...jar, origin: 'https://evil.test' } })).status === 403);

check('a student cannot turn on admin two-step', (await go('two-step-start', {}, { token: fresh.access })).status === 403);
sql(`insert into public.admins select id from login.accounts where email = '${ana}'`);
const { link } = await go('two-step-start', {}, { token: fresh.access }), secret = (() => { const bits = [.../secret=(\w+)/.exec(link)[1]].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''); return Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2))); })();
const num = totp(secret, Math.floor(Date.now() / 30000)), claims = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url'));
check('admin needs the authenticator number', claims(fresh.access).aal === 'aal1' && (await go('two-step', { code: wrong(num) }, { token: fresh.access })).status === 400);
const boss = await go('two-step', { code: num }, { token: fresh.access });
check('the right number gives admin access, once', boss.status === 200 && claims(boss.access).aal === 'aal2' && (await go('two-step', { code: num }, { token: fresh.access })).status === 400);
check('it cannot be swapped for a new authenticator', (await go('two-step-start', {}, { token: fresh.access })).status === 403);
check('admin release works with our token, and not without the number', (await fetch(DB_URL + '/rpc/admin_release', { method: 'POST', headers: { Authorization: 'Bearer ' + boss.access, 'Content-Type': 'application/json', apikey: process.env.PUBLIC_KEY ?? '' }, body: '{"reason":"test"}' })).status === 200 && (await fetch(DB_URL + '/rpc/admin_release', { method: 'POST', headers: { Authorization: 'Bearer ' + fresh.access, 'Content-Type': 'application/json', apikey: process.env.PUBLIC_KEY ?? '' }, body: '{"reason":"test"}' })).status >= 400);
check('the authenticator secret is locked in the database', !sql('select secret_locked from login.two_step').includes(/secret=(\w+)/.exec(link)[1]));

check('deleting needs the password again', (await go('delete', { password: 'nope nope nope' }, { token: fresh.access })).status === 400);
await go('delete', { password: 'ferry ride at dusk' }, { token: fresh.access });
check('and then the account is gone', sql(`select count(*) from login.accounts where email = '${ana}'`) === '0' && (await go('refresh', { refresh: fresh.refresh })).status === 401);
const net = []; for (let i = 0; i < 620; i++) net.push(await go('nothing', {}, { headers: { 'x-ip': '9.9.9.9' } }));
check('one address is stopped at 600 in ten minutes, others are not', net.filter((r) => r.status === 429).length >= 20 && (await go('nothing', {}, { headers: { 'x-ip': '8.8.8.8' } })).status === 404);
console.log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} login checks passed.`); process.exit(bad ? 1 : 0);
