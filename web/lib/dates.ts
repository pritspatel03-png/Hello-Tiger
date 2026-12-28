import { createHash } from 'node:crypto';

/** One date, the way Google wants it. The other phone wrote the plan, so nothing in it is trusted: null means leave it out.
 *  No name and no email: other people may see this calendar. */
export function event(who: string, message: number, body: string, now = Date.now()) {
  let x: { at?: unknown; idea?: unknown; place?: unknown }; try { x = JSON.parse(body); } catch { return null; }
  if (typeof x?.at !== 'string' || typeof x.idea !== 'string' || typeof x.place !== 'string') return null;
  const at = Date.parse(x.at), time = (ms: number) => ({ dateTime: new Date(ms).toISOString(), timeZone: 'America/Halifax' });
  if (!(at > now && at < now + 366 * 86400_000)) return null;
  // always the same id for the same date, so asking twice never makes two
  return { id: createHash('sha256').update(`${who}|${message}`).digest('hex'), summary: `Date: ${x.idea.slice(0, 80)}`, location: x.place.slice(0, 80), start: time(at), end: time(at + 2 * 3600_000), visibility: 'private' };
}
