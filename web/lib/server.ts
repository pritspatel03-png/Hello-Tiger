import 'server-only';
import { createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createTransport, type SendMailOptions } from 'nodemailer';
import { email as write, plain, type Plain } from './emails';

export const need = (n: string) => { const v = process.env[n]; if (!v) throw new Error('Missing ' + n); return v; };
const dev = process.env.NODE_ENV !== 'production';

/** The secret key skips every database rule. Only where no student login could do the job. */
export const secretClient = () => createClient(need('NEXT_PUBLIC_SUPABASE_URL'), need('SUPABASE_SECRET_KEY'), { auth: { persistSession: false } });
/** The database as this student sees it, with all its rules. */
export const asStudent = (req: Request) => createClient(need('NEXT_PUBLIC_SUPABASE_URL'), need('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get('authorization') ?? '' } } });

export const ip = (r: Request) => r.headers.get('x-vercel-forwarded-for') ?? 'unknown';
export async function isHuman(token: string, address: string) {
  if (dev && !process.env.TURNSTILE_SECRET_KEY) return true; // your own computer only
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: need('TURNSTILE_SECRET_KEY'), response: token, remoteip: address }) });
  return (await r.json()).success === true;
}
/** `pool` keeps the connection open, for many emails in a row. Close it after. */
export const mailer = (pool = false) => createTransport({
  pool, host: process.env.SMTP_HOST || 'smtp.gmail.com', port: 465, secure: true, connectionTimeout: 10_000, socketTimeout: 20_000,
  auth: { user: need('SMTP_USER'), pass: need('SMTP_PASS') },
} as Parameters<typeof createTransport>[0]);
/** Sends one of the emails in emails.ts. True if the mail server took it. */
export async function email(to: string, kind: Parameters<typeof write>[0], fill: Omit<Parameters<typeof write>[1], 'site'>, via?: ReturnType<typeof mailer>) {
  const { subject, html, text } = write(kind, { site: need('NEXT_PUBLIC_SITE_URL'), ...fill });
  // the pictures travel inside the email: Outlook hides pictures from the web until someone allows them. next.config.ts ships the files
  const files = new Set<string>(), body = html.replace(/src="[^"]*\/email\/(\w+)\.png"/g, (_, f: string) => { files.add(f); return `src="cid:${f}@hello-tiger"`; });
  const attachments = [...files].map((f) => ({ filename: f + '.png', path: join(process.cwd(), 'public', 'email', f + '.png'), cid: f + '@hello-tiger', contentDisposition: 'inline' as const }));
  return post(to, kind, { subject, html: body, text, attachments }, via);
}
/** The emails without pictures: about someone's account, their data, and the launch. */
export const note = (to: string, kind: Plain, fill: Parameters<typeof plain>[1], o: { foot?: string[]; headers?: Record<string, string>; via?: ReturnType<typeof mailer> } = {}) => post(to, kind, { ...plain(kind, fill, o.foot), headers: o.headers }, o.via);
async function post(to: string, kind: string, mail: SendMailOptions, via?: ReturnType<typeof mailer>) {
  const ok = await send(to, mail, via);
  await secretClient().rpc('count_email', { p_kind: kind, p_ok: ok }).then(() => {}, () => {}); // a lost count must not lose an email
  return ok;
}
async function send(to: string, mail: SendMailOptions, via?: ReturnType<typeof mailer>) {
  // zz000... are the made-up students from supabase/tests, so nothing goes to the real dal.ca
  if (dev && (!process.env.SMTP_PASS || /^zz000/.test(to))) { console.log(`\n--- email (your computer only) ---\n${mail.subject}\n${mail.text}\n---`); return true; }
  try {
    await (via ?? mailer()).sendMail({ from: { name: 'Hello Tiger', address: need('SMTP_USER') }, to, ...mail });
    return true;
  } catch (e) { await oops('email', e); return false; } // the full error can hold an address
}

/** Removes a deleted student's files at once. If this fails, the hourly clean-up finds them. */
export async function wipe(account: string) {
  const store = secretClient().storage;
  for (const bucket of ['photos', 'blurs', 'selfies', 'voice', 'exports']) for (let n = 0; n < 50; n++) {
    const { data } = await store.from(bucket).list(account, { limit: 100 });
    if (!data?.length || (await store.from(bucket).remove(data.map((f) => `${account}/${f.name}`))).error) break;
  }
}

/** Who is asking? Checks the signature, the time, and that the login was not ended. Anything odd means nobody. */
export async function student(req: Request): Promise<string | null> {
  let sub: string, session: string;
  try {
    const [h, p, s] = (req.headers.get('authorization') ?? '').replace('Bearer ', '').split('.');
    const { kty, crv, x, y } = JSON.parse(need('LOGIN_SIGNING_KEY')), key = { kty, crv, x, y }; // the public half is enough to check
    if (!verify('sha256', Buffer.from(h + '.' + p), { key: createPublicKey({ key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))) return null;
    const c = JSON.parse(Buffer.from(p, 'base64url').toString()) as { sub: string; session_id: string; exp: number };
    if (c.exp < Date.now() / 1000) return null;
    sub = c.sub; session = c.session_id;
  } catch { return null; }
  const live = await secretClient().rpc('login_live', { p_account: sub, p_session: session });
  if (live.error) { await oops('login check', live.error); throw new Error('login check'); } // the database is down, which is not "log in again". Still nobody gets in
  return live.data === true ? sub : null;
}
export const allow = async (key: string, max: number, seconds: number) => (await secretClient().rpc('login_allow', { p_key: `${key}/${seconds}`, p_max: max, p_seconds: seconds })).data === true;
/** Something broke. Vercel's log gets one line, and the admin's "Is it working?" page counts it. Only a place and a kind: never who, never the error's words. */
export async function oops(place: string, e?: unknown) {
  const x = (e ?? {}) as { code?: unknown; message?: string }, what = String(x.code ?? (/^[a-z_]{3,30}( \d{3})?$/.test(x.message ?? '') ? x.message : 'failed')); // "google 500" is our own word for it
  console.error(place, what);
  await secretClient().rpc('problem', { p_place: place, p_what: what }).abortSignal(AbortSignal.timeout(3000)).then(() => {}, () => {}); // the database itself may be what broke
}
export const no = (error: string, status: number) => Response.json({ error }, { status });

/** Phones show only this text. Never a name or a message on the lock screen. */
export async function push(tokens: string[], body: string) {
  let sent = 0; const failed: string[] = [];
  for (let i = 0; i < tokens.length; i += 100) { // Expo takes 100 at a time
    const some = tokens.slice(i, i + 100), r = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.EXPO_ACCESS_TOKEN && { Authorization: 'Bearer ' + process.env.EXPO_ACCESS_TOKEN }) }, body: JSON.stringify(some.map((to) => ({ to, body, sound: 'default' }))), signal: AbortSignal.timeout(15_000) }).catch(() => null); // one bad batch must not stop the rest, or the emails after it
    if (r?.ok) sent += some.length; else { failed.push(...some); await oops('phone alerts', new Error('expo ' + (r?.status ?? 503))); }
  }
  return { sent, failed };
}
export async function ring() {
  const { data, error } = await secretClient().rpc('take_alerts');
  if (error) throw new Error('take_alerts');
  const { failed } = await push(data as string[], 'New message');
  if (failed.length) await secretClient().rpc('alerts_back', { p_tokens: failed }); // the next ring, or the hourly job, tries again
}

/** The unsubscribe link. Signed, so nobody can take someone else off the list. */
const mark = (e: string) => createHmac('sha256', need('LOGIN_CODE_KEY')).update('leave|' + e).digest('base64url');
export const leaveLink = (e: string) => `${need('NEXT_PUBLIC_SITE_URL')}/leave?t=${Buffer.from(e).toString('base64url')}.${mark(e)}`;
export function whoLeaves(t: string) {
  const [e, k] = t.split('.'), who = Buffer.from(e ?? '', 'base64url').toString(), want = Buffer.from(mark(who)), got = Buffer.from(k ?? '');
  return want.length === got.length && timingSafeEqual(want, got) ? who : null;
}
