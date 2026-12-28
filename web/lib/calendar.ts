import 'server-only';
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { event } from './dates';
import { busyTimes } from './ics';
import { fetchCalendar } from './safe-fetch';
import { need, secretClient } from './server';

export type Kind = 'google' | 'outlook' | 'link' | 'file';
type Slot = [string, string];

// the key to someone's calendar is locked before it reaches the database
const key = () => { const k = Buffer.from(need('LOGIN_LOCK_KEY'), 'base64'); if (k.length !== 32) throw new Error('LOGIN_LOCK_KEY'); return k; };
const lock = (s: string) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv), x = Buffer.concat([c.update(s, 'utf8'), c.final()]); return [iv, c.getAuthTag(), x].map((y) => y.toString('base64')).join('.'); };
const unlock = (s: string) => { const [iv, tag, x] = s.split('.').map((y) => Buffer.from(y, 'base64')), d = createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(x), d.final()]).toString('utf8'); };

const providers = {
  // both ask for the smallest permission there is: when, not what. `dates` is asked for only when someone switches that on
  google: { id: 'GOOGLE_CLIENT_ID', secret: 'GOOGLE_CLIENT_SECRET', login: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/calendar.freebusy', extra: { access_type: 'offline', prompt: 'consent' } },
  outlook: { id: 'MICROSOFT_CLIENT_ID', secret: 'MICROSOFT_CLIENT_SECRET', login: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', scope: 'offline_access https://graph.microsoft.com/Calendars.ReadBasic', extra: {} },
} as const;
export type Provider = keyof typeof providers;
// lets us make one calendar of our own and write in that. Their other events stay out of reach
const DATES = 'https://www.googleapis.com/auth/calendar.app.created', GOOGLE = 'https://www.googleapis.com/calendar/v3/calendars';
export const isProvider = (k: string): k is Provider => Object.hasOwn(providers, k);
export const ready = (k: Provider) => !!process.env[providers[k].id] && !!process.env[providers[k].secret];
const back = (k: Provider) => `${need('NEXT_PUBLIC_SITE_URL')}/api/calendar/back/${k}`;

// the state ties the visit to one student. Without it, someone could send you a link that adds your calendar to their account
const sign = (body: string) => createHmac('sha256', need('LOGIN_CODE_KEY')).update('calendar|' + body).digest('base64url');
export function loginLink(k: Provider, who: string, dates = false) {
  const body = `${who}.${k}.${Date.now() + 600_000}`, p = providers[k];
  return `${p.login}?${new URLSearchParams({ client_id: need(p.id), redirect_uri: back(k), response_type: 'code', scope: p.scope + (dates && k === 'google' ? ' ' + DATES : ''), state: `${body}.${sign(body)}`, ...p.extra })}`;
}
export function stateOk(state: string, k: Provider, who: string) {
  const i = state.lastIndexOf('.'), body = state.slice(0, i), mine = Buffer.from(sign(body)), got = Buffer.from(state.slice(i + 1)), [w, kind, until] = body.split('.');
  return mine.length === got.length && timingSafeEqual(mine, got) && w === who && kind === k && +until > Date.now();
}

async function tokens(k: Provider, extra: Record<string, string>) {
  const p = providers[k], r = await fetch(p.token, { method: 'POST', body: new URLSearchParams({ client_id: need(p.id), client_secret: need(p.secret), ...extra }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${k} token ${r.status}`);
  return (await r.json()) as { access_token: string; refresh_token?: string; scope?: string };
}
async function read(k: Provider, access: string): Promise<Slot[]> {
  const from = new Date(), to = new Date(Date.now() + 14 * 86400_000), headers = { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }, signal = AbortSignal.timeout(8000);
  if (k === 'google') {
    const r = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', { method: 'POST', headers, signal, body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: 'primary' }] }) });
    if (!r.ok) throw new Error('google ' + r.status);
    return ((await r.json()).calendars?.primary?.busy ?? []).map((b: { start: string; end: string }) => [b.start, b.end]);
  }
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/calendarView?${new URLSearchParams({ startDateTime: from.toISOString(), endDateTime: to.toISOString(), $select: 'start,end,showAs,isAllDay', $top: '200' })}`, { headers: { ...headers, Prefer: 'outlook.timezone="UTC"' }, signal });
  if (!r.ok) throw new Error('outlook ' + r.status);
  return ((await r.json()).value as { start: { dateTime: string }; end: { dateTime: string }; showAs: string; isAllDay: boolean }[]).filter((e) => e.showAs !== 'free' && !e.isAllDay).map((e) => [e.start.dateTime + 'Z', e.end.dateTime + 'Z']);
}

const save = async (who: string, kind: Kind, slots: Slot[], secret?: string) => {
  const { error } = await secretClient().rpc('calendar_sync', { who, what: kind, slots, locked: secret ? lock(secret) : null });
  if (error) throw new Error('calendar_sync');
};
export async function addProvider(who: string, k: Provider, code: string) {
  const t = await tokens(k, { grant_type: 'authorization_code', code, redirect_uri: back(k) });
  if (!t.refresh_token) throw new Error('no refresh token');
  await save(who, k, await read(k, t.access_token), t.refresh_token);
  if (!t.scope?.split(' ').includes(DATES)) return false; // people can untick it on Google's page
  const { id } = await (await google(t.access_token, 'POST', '', { summary: 'Hello Tiger dates', timeZone: 'America/Halifax' })).json();
  await run('dates_to', { who, cal: id });
  return true;
}
export const addLink = async (who: string, link: string) => save(who, 'link', busyTimes(await fetchCalendar(link)), link);
export const addFile = (who: string, text: string) => save(who, 'file', busyTimes(text));

/** Every few hours, from the cron job. A calendar that fails is skipped and tried again later. */
export async function syncDue() {
  const { data, error } = await secretClient().rpc('calendars_due');
  if (error) throw new Error('calendars_due');
  await Promise.all((data as { user_id: string; kind: 'google' | 'outlook' | 'link'; secret_locked: string }[]).map(async (c) => {
    try {
      const secret = unlock(c.secret_locked);
      if (c.kind === 'link') return await addLink(c.user_id, secret);
      const t = await tokens(c.kind, { grant_type: 'refresh_token', refresh_token: secret });
      await save(c.user_id, c.kind, await read(c.kind, t.access_token), t.refresh_token ?? secret);
    } catch { console.error('calendar sync failed', c.kind); }
  }));
}

const run = async (f: string, x: object) => { const { data, error } = await secretClient().rpc(f, x); if (error) throw new Error(f); return data; };
async function google(access: string, method: 'POST' | 'PUT' | 'DELETE', path: string, body?: object) {
  const r = await fetch(GOOGLE + path, { method, headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('google ' + r.status);
  return r;
}
/** Puts accepted dates in the calendar of everyone who switched that on, and takes cancelled ones out. One date right after a yes, all that are waiting from the cron job. */
export async function syncDates(mid: number | null = null) {
  if (!ready('google')) return;
  const due = (await run('dates_due', { mid })) as { user_id: string; message_id: number; body: string; off: boolean; secret_locked: string; own_calendar: string }[];
  await Promise.all([...new Set(due.map((d) => d.user_id))].map(async (who) => {
    const mine = due.filter((d) => d.user_id === who);
    try {
      const { access_token } = await tokens('google', { grant_type: 'refresh_token', refresh_token: unlock(mine[0].secret_locked) }), path = `/${encodeURIComponent(mine[0].own_calendar)}/events`;
      for (const d of mine) {
        const e = event(who, d.message_id, d.body);
        // a date that has passed or makes no sense is only ticked off
        if (e && d.off) await google(access_token, 'DELETE', `${path}/${e.id}`).catch((x) => { if (!/ (404|410)$/.test(x.message)) throw x; });
        else if (e) await google(access_token, 'POST', path, e).catch((x) => { if (!/ 409$/.test(x.message)) throw x; return google(access_token, 'PUT', `${path}/${e.id}`, { ...e, status: 'confirmed' }); });
        await run('date_done', { who, mid: d.message_id, off: d.off });
      }
    } catch (x) {
      console.error('dates failed', (x as Error).message);
      // they deleted the calendar, or took the permission back: the switch goes off, so the app tells the truth
      if (/^google (token 400|401|404|410)$/.test((x as Error).message)) await run('dates_to', { who, cal: null }).catch(() => {});
    }
  }));
}
