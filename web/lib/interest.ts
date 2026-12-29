// The home page form: "are you interested?" Copy to web/lib/interest.ts. It never makes an account; that happens in the app.
import { createHash, createHmac, randomBytes } from 'node:crypto';

export type Setup = { dbUrl: string; dbKey: string; codeKey: string; site: string; ip: (r: Request) => string; isHuman: (token: string, ip: string) => Promise<boolean>; send: (to: string, name: string, link: string) => Promise<void>; later: (job: () => Promise<void>) => void };
const hash = (t: string) => createHash('sha256').update(t).digest('base64url');

export function makeInterest(o: Setup) {
  const db = async (fn: string, args: object = {}) => {
    const r = await fetch(`${o.dbUrl}/rpc/login_${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: o.dbKey, ...(o.dbKey.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + o.dbKey }) }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`login_${fn} ${r.status}`); const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  const say = (error: string, status = 400) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } }), ok = () => Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  return async (req: Request): Promise<Response> => {
    try {
      if (req.headers.get('origin') !== o.site) return say('Not here.', 403);
      const raw = await req.text(); if (raw.length > 4000) return say('Too big.', 413);
      let b: Record<string, unknown>; try { b = JSON.parse(raw); } catch { return say('Not readable.'); } if (!b || typeof b !== 'object') return say('Not readable.');
      const ip = createHmac('sha256', o.codeKey).update(o.ip(req)).digest('base64url').slice(0, 16);
      if (!(await db('allow', { p_key: `form:${ip}/600`, p_max: 300, p_seconds: 600 }))) return say('Too many tries. Wait a few minutes.', 429);
      if (typeof b.confirm === 'string') return (await db('interest_confirm', { p_hash: hash(b.confirm) })) ? ok() : say('That link is old.');
      if (b.website) return ok(); // a hidden box only bots fill in
      if (b.want === 'no') { await db('interest_no'); return ok(); }
      const email = String(b.email ?? '').trim().toLowerCase(), name = String(b.name ?? '').trim();
      if (!/^(?=[^@]{2,40}@)[a-z0-9]+([._-][a-z0-9]+)*@dal\.ca$/.test(email)) return say('Use your Dal email, like ab123456 or first.last.');
      if (!name || name.length > 24 || /[<>\r\n]|https?:/i.test(name)) return say('Add your name.');
      if (typeof b.age !== 'number' || !Number.isInteger(b.age) || b.age > 99) return say('Add your age.');
      if (b.age < 18) return say('Hello Tiger is only for students 18 and older, so we can’t add you.'); // and nothing is saved
      if (!['yes', 'maybe'].includes(b.want as string) || !['iphone', 'android', 'other'].includes(b.device as string) || b.agreed !== true) return say('Something is missing. Check the form.');
      if (!(await o.isHuman(String(b.human ?? ''), o.ip(req)))) return say('Please try the check again.');
      if (!(await db('allow', { p_key: `form:${hash(email).slice(0, 16)}/600`, p_max: 2, p_seconds: 600 }))) return ok(); // no flooding someone's inbox
      const key = randomBytes(32).toString('base64url');
      // same answer whether or not they were already on the list
      if (await db('interest', { p_email: email, p_name: name, p_want: b.want, p_age: b.age, p_device: b.device, p_hash: hash(key) })) o.later(() => o.send(email, name, `${o.site}/#confirm=${key}`));
      return ok();
    } catch (e) { console.error('interest', e instanceof Error ? e.message : 'failed'); return say('Something broke on our side. Try again in a minute.', 500); }
  };
}
