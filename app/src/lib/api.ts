import { getAccess } from './login';

// Our own website's small servers: alerts, GIFs, calendars and calls. Always with the student's own key.
export const SITE = process.env.EXPO_PUBLIC_SITE_URL ?? '';
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
export async function api<T>(path: string, body?: object): Promise<T> {
  const key = await getAccess();
  if (!key) throw new ApiError('Log in again.', 401);
  let r: Response;
  try { r = await fetch(`${SITE}/api/${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + key, ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) }); } catch { throw new ApiError('You’re offline.', 0); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error ?? 'Something broke on our side. Try again in a minute.', r.status);
  return j as T;
}
/** Rings the other phone now. If this fails, the hourly job sends it later. */
export const ring = () => void api('ring', {}).catch(() => {});
/** What to say when something fails: our own words, never the machine's */
export const said = (e: unknown, other = 'That didn’t work. Try again.') => (e instanceof ApiError || (e as Error)?.constructor?.name === 'LoginError' ? (e as Error).message : other);
