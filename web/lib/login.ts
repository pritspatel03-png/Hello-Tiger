// Hello Tiger's own login server. No outside login service and no packages: only Node's crypto.
// In Next.js: copy to web/lib/login.ts and use route.ts. Every rule about tries and limits is in login.sql.
import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, randomBytes, randomInt, scrypt, sign, timingSafeEqual, verify } from 'node:crypto';

export type SigningKey = { kty: string; crv: string; x: string; y: string; d: string; kid: string };

export type Mail = { to: string; kind: 'code' | 'known' | 'changed' | 'locked'; code?: string; purpose?: string };
export type Setup = {
  dbUrl: string; dbKey: string;        // https://xxx.supabase.co/rest/v1 and the secret key
  signingKey: SigningKey;              // the ES256 key you made and imported into Supabase
  codeKey: string; lockKey: string;    // openssl rand -base64 32, each its own
  site: string;                        // https://hellotiger.example, the only website allowed to call this
  send: (m: Mail) => Promise<void>; isHuman: (token: string, ip: string) => Promise<boolean>;
  wipe?: (account: string) => Promise<void>; // removes a deleted student's files
  isLeaked?: (password: string) => Promise<boolean>; later?: (job: () => Promise<void>) => void; ip: (r: Request) => string;
};

const COST = { N: 2 ** 16, r: 8, p: 2, maxmem: 256 * 1024 * 1024 }; // OWASP's scrypt setting: 64 MB per try
const MINUTES = 15, EMAIL = /^(?=[^@]{2,40}@)[a-z0-9]+([._-][a-z0-9]+)*@dal\.ca$/;
const derive = (p: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(p.normalize('NFKC'), salt, 32, COST, (e, k) => (e ? no(e) : ok(k))));
export const hashPassword = async (p: string) => { const salt = randomBytes(16); return `scrypt$${salt.toString('base64')}$${(await derive(p, salt)).toString('base64')}`; };
const nobody = `scrypt$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`;
/** Takes the same time when there is no account, so the clock gives nothing away. */
export const checkPassword = async (p: string, stored?: string | null) => { const [, salt, key] = (stored ?? nobody).split('$'); const same = timingSafeEqual(await derive(p, Buffer.from(salt!, 'base64')), Buffer.from(key!, 'base64')); return same && !!stored; };
/** Asks Have I Been Pwned with only the first 5 letters of a hash, so the password never leaves. If it is down, people can still sign up. */
export async function isLeaked(p: string) {
  const h = createHash('sha1').update(p).digest('hex').toUpperCase();
  try { const r = await fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5), { headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(2000) }); return r.ok && (await r.text()).split('\n').some((l) => l.startsWith(h.slice(5) + ':') && !l.trim().endsWith(':0')); } catch { return false; }
}
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
const sha = (t: string) => createHash('sha256').update(t).digest('base64url');
const newToken = () => randomBytes(32).toString('base64url');
// ---- authenticator app numbers (RFC 6238)
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const base32 = (b: Buffer) => [...b].map((x) => x.toString(2).padStart(8, '0')).join('').match(/.{1,5}/g)!.map((x) => A[parseInt(x.padEnd(5, '0'), 2)]).join('');
export const totp = (secret: Buffer, step: number) => { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(step)); const h = createHmac('sha1', secret).update(c).digest(), o = h[19]! & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };

class Stop extends Error { constructor(public status: number, public say: string) { super(say); } }
const WRONG = 'That email and password don’t match. After five tries, wait 15 minutes or use a code.', BAD_CODE = 'That code didn’t work. Check it, or get a new one.', SLOW = 'Too many tries. Wait a few minutes.';

export function makeLogin(o: Setup) {
  const priv = createPrivateKey({ key: o.signingKey, format: 'jwk' }), pub = createPublicKey(priv), later = o.later ?? ((job) => void job().catch(() => {}));
  const lock = Buffer.from(o.lockKey, 'base64'); if (lock.length !== 32) throw new Error('lockKey must be 32 bytes in base64');
  const codeHash = (email: string, purpose: string, code: string) => createHmac('sha256', o.codeKey).update(`${email}|${purpose}|${code}`).digest('base64url');
  const db = async (fn: string, args: object) => {
    const r = await fetch(`${o.dbUrl}/rpc/login_${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: o.dbKey, ...(o.dbKey.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + o.dbKey }) }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`login_${fn} ${r.status}`); const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  const access = (account: string, session: string, two: boolean) => { const now = Math.floor(Date.now() / 1000), body = b64({ alg: 'ES256', typ: 'JWT', kid: o.signingKey.kid }) + '.' + b64({ iss: o.site, aud: 'authenticated', role: 'authenticated', sub: account, session_id: session, aal: two ? 'aal2' : 'aal1', iat: now, exp: now + MINUTES * 60 }); return body + '.' + sign('sha256', Buffer.from(body), { key: priv, dsaEncoding: 'ieee-p1363' }).toString('base64url'); };
  const lockUp = (b: Buffer) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lock, iv), x = Buffer.concat([c.update(b), c.final()]); return [iv, c.getAuthTag(), x].map((y) => y.toString('base64')).join('.'); };
  const unlock = (s: string) => { const [iv, tag, x] = s.split('.').map((y) => Buffer.from(y, 'base64')); const d = createDecipheriv('aes-256-gcm', lock, iv!); d.setAuthTag(tag!); return Buffer.concat([d.update(x!), d.final()]); };

  return async function login(req: Request, action: string): Promise<Response> {
    const web = req.headers.get('x-client') !== 'phone', head = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: head });
    const cookie = (v: string, age: number) => head.append('Set-Cookie', `__Secure-ht=${v}; Path=/api/login; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`);
    try {
      if (req.method !== 'POST') throw new Stop(405, 'Not here.');
      // a browser always says where it came from: only our own site may call this
      const from = req.headers.get('origin'); if (from ? from !== o.site : web) throw new Stop(403, 'Not here.');
      const raw = await req.text(); if (raw.length > 4000) throw new Stop(413, 'Too big.');
      let b: Record<string, unknown>; try { b = raw ? JSON.parse(raw) : {}; } catch { throw new Stop(400, 'Not readable.'); } if (!b || typeof b !== 'object') throw new Stop(400, 'Not readable.');
      const text = (k: string, max = 200) => (typeof b[k] === 'string' && (b[k] as string).length <= max ? (b[k] as string) : '');
      const ip = createHmac('sha256', o.codeKey).update(o.ip(req)).digest('base64url').slice(0, 16);
      // loose, because hundreds of people on campus Wi-Fi share one address. Getting a new token is not counted
      if (action !== 'refresh' && !(await db('allow', { p_key: `ip:${ip}/600`, p_max: 600, p_seconds: 600 }))) throw new Stop(429, SLOW);

      const email = () => { const e = text('email').trim().toLowerCase(); if (!EMAIL.test(e)) throw new Stop(400, 'Use your Dal email, like ab123456@dal.ca or first.last@dal.ca.'); return e; };
      const human = async () => { if (!(await o.isHuman(text('human', 3000), o.ip(req)))) throw new Stop(400, 'Please try the check again.'); };
      const goodPassword = async () => { const p = text('password'); if (p.length < 10) throw new Stop(400, 'Use 10 characters or more.'); if (await (o.isLeaked ?? isLeaked)(p)) throw new Stop(400, 'That password has leaked from another site. Pick a different one.'); return p; };
      const start = async (account: string) => { const t = newToken(), device = text('device', 60) || (web ? 'Web browser' : 'Phone'), s = await db('new_session', { p_account: account, p_refresh: sha(t), p_device: device }); return give(account, s, false, t); };
      const give = (account: string, s: string, two: boolean, t: string) => { if (web) cookie(t, 60 * 86400); return reply({ access: access(account, s, two), expires_in: MINUTES * 60, id: account, ...(web ? {} : { refresh: t }) }); };
      const sendCode = async (e: string, purpose: string, pending?: string) => {
        const code = String(randomInt(1e6)).padStart(6, '0'), what = await db('start_code', { p_email: e, p_purpose: purpose, p_hash: codeHash(e, purpose, code), p_pending: pending ?? null });
        if (what === 'limit') throw new Stop(429, 'You’ve asked for a few codes already. Wait 15 minutes.');
        if (what !== 'nothing') later(() => o.send({ to: e, kind: what, code, purpose })); // after the reply, so the timing is the same
        return reply({ sent: true });
      };
      const checkCode = async (purpose: string, e = email()) => { const c = text('code').replace(/\D/g, ''), who = c.length === 6 ? await db('check_code', { p_email: e, p_purpose: purpose, p_hash: codeHash(e, purpose, c) }) : null; if (!who) throw new Stop(400, BAD_CODE); return who as string; };
      const tryPassword = async (e: string) => { const [a] = (await db('password_begin', { p_email: e })) as { account: string; pass_hash: string }[]; if (!(await checkPassword(text('password'), a?.pass_hash))) { later(async () => { for (const to of (await db('wrong', { p_email: e })) as string[]) await o.send({ to, kind: 'locked' }); }); throw new Stop(400, WRONG); } await db('password_ok', { p_account: a!.account }); return a!.account; };
      const oldToken = () => (web ? /(?:^|; )__Secure-ht=([\w-]{43})(?:;|$)/.exec(req.headers.get('cookie') ?? '')?.[1] : text('refresh')) || '';
      const me = async () => {
        const [h, p, s] = (req.headers.get('authorization') ?? '').replace('Bearer ', '').split('.'); if (!h || !p || !s) throw new Stop(401, 'Log in again.');
        if (!verify('sha256', Buffer.from(h + '.' + p), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))) throw new Stop(401, 'Log in again.');
        const c = JSON.parse(Buffer.from(p, 'base64url').toString()) as { sub: string; session_id: string; exp: number }; if (c.exp < Date.now() / 1000 || !(await db('live', { p_account: c.sub, p_session: c.session_id }))) throw new Stop(401, 'Log in again.');
        return { id: c.sub, session: c.session_id };
      };

      switch (action) {
        case 'signup': { const e = email(); await human(); return await sendCode(e, 'signup', await hashPassword(await goodPassword())); }
        case 'signup-check': return await start(await checkCode('signup'));
        case 'password': return await start(await tryPassword(email()));
        case 'code': { const e = email(); await human(); return await sendCode(e, 'login'); }
        case 'code-check': return await start(await checkCode('login'));
        case 'forgot': { const e = email(); await human(); return await sendCode(e, 'reset'); }
        case 'forgot-check': { const who = await checkCode('reset'), t = newToken(); await db('ticket', { p_account: who, p_hash: sha(t) }); return reply({ ticket: t }); }
        case 'forgot-finish': {
          const who = await db('new_password', { p_ticket: sha(text('ticket')), p_pass: await hashPassword(await goodPassword()) }); if (!who) throw new Stop(400, 'That took too long. Start again.');
          const to = await db('email', { p_account: who }); later(() => o.send({ to, kind: 'changed' })); return await start(who);
        }
        case 'refresh': {
          const old = oldToken(), t = newToken(), [s] = old ? await db('refresh', { p_old: sha(old), p_new: sha(t) }) : []; if (!s) { cookie('', 0); throw new Stop(401, 'Log in again.'); }
          return give(s.account, s.session, s.two_step, t);
        }
        case 'logout': { const m = await me(); await db('end', { p_account: m.id, p_session: m.session }); cookie('', 0); return reply({ ok: true }); }
        case 'logout-all': { const m = await me(); await db('end', { p_account: m.id }); cookie('', 0); return reply({ ok: true }); }
        case 'devices': { const m = await me(); return reply({ here: m.session, devices: await db('devices', { p_account: m.id }) }); }
        case 'device-end': { const m = await me(), id = text('id'); if (!/^[0-9a-f-]{36}$/.test(id)) throw new Stop(400, 'Not found.'); await db('end', { p_account: m.id, p_session: id }); return reply({ ok: true }); }
        case 'delete-code': { const m = await me(); return await sendCode(await db('email', { p_account: m.id }), 'delete'); }
        case 'delete': { const m = await me(), e = await db('email', { p_account: m.id }), who = b.code ? await checkCode('delete', e) : await tryPassword(e); if (who !== m.id) throw new Stop(400, WRONG); await db('delete', { p_account: m.id }); if (o.wipe) later(() => o.wipe!(m.id)); cookie('', 0); return reply({ ok: true }); }
        case 'two-step-start': { const m = await me(), secret = randomBytes(20); if (!(await db('two_step_save', { p_account: m.id, p_secret: lockUp(secret) }))) throw new Stop(403, 'Not here.'); return reply({ link: `otpauth://totp/Hello%20Tiger%20admin?secret=${base32(secret)}&issuer=Hello%20Tiger` }); }
        case 'two-step': {
          const m = await me(); if (!(await db('allow', { p_key: `2fa:${m.id}/600`, p_max: 5, p_seconds: 600 }))) throw new Stop(429, SLOW);
          const [t] = await db('two_step_get', { p_account: m.id }), now = Math.floor(Date.now() / 30000), c = text('code'); if (!t || !/^\d{6}$/.test(c)) throw new Stop(400, BAD_CODE);
          const secret = unlock(t.secret_locked), step = [now - 1, now, now + 1].find((s) => timingSafeEqual(Buffer.from(totp(secret, s)), Buffer.from(c)));
          if (!step || !(await db('two_step_pass', { p_account: m.id, p_session: m.session, p_step: step }))) throw new Stop(400, BAD_CODE);
          return reply({ access: access(m.id, m.session, true), expires_in: MINUTES * 60 });
        }
        default: throw new Stop(404, 'Not here.');
      }
    } catch (e) {
      if (e instanceof Stop) return reply({ error: e.say }, e.status);
      console.error('login', action, e instanceof Error ? e.message : 'failed'); // never the email, code or password
      return reply({ error: 'Something broke on our side. Try again in a minute.' }, 500);
    }
  };
}
