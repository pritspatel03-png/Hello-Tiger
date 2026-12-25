import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Talks to our own login server (starter/login). The long key sits in the Keychain or Keystore, and on the web in a cookie the page can't read.
// The short one lives only in memory and lasts 15 minutes.
const URL = (process.env.EXPO_PUBLIC_SITE_URL ?? '') + '/api/login', web = Platform.OS === 'web', KEY = 'hello-tiger-login';
const LOCKED = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
type Keys = { access: string; refresh?: string; expires_in: number; id: string };
export class LoginError extends Error { constructor(message: string, public status: number) { super(message); } }

let now: { access: string; until: number; id: string } | null = null, asking: Promise<string | null> | null = null;
const watchers = new Set<(id: string | null) => void>();
let held = false, out = false; // out: the server said this browser has no login, so don't ask again

const tell = () => { if (!held) watchers.forEach((w) => w(now?.id ?? null)); };
/** Keeps the page still after a new password, until they have read that it worked. */
export const holdLogin = (on: boolean) => { held = on; if (!on && now) tell(); };
/** Runs when someone logs in or out. Also runs at once if already logged in, because the key can arrive before the page does. */
export const onLogin = (w: (id: string | null) => void) => { watchers.add(w); if (now) w(now.id); return () => void watchers.delete(w); };
export const myId = () => now?.id ?? null;

async function ask<T>(action: string, body: object = {}, token?: string): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${URL}/${action}`, { method: 'POST', credentials: web ? 'same-origin' : 'omit', headers: { 'Content-Type': 'application/json', ...(!web && { 'x-client': 'phone' }), ...(token && { Authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) });
  } catch { throw new LoginError('You’re offline.', 0); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new LoginError(j.error ?? 'Something broke on our side. Try again in a minute.', r.status);
  return j as T;
}
async function keep(k: Keys) {
  if (!web && k.refresh) await SecureStore.setItemAsync(KEY, k.refresh, LOCKED); // saved first: the old one no longer works
  const fresh = now?.id !== k.id; out = false;
  now = { access: k.access, until: Date.now() + (k.expires_in - 60) * 1000, id: k.id };
  if (fresh) tell();
  return k.access;
}
async function forget() { now = null; out = true; if (!web) await SecureStore.deleteItemAsync(KEY); tell(); }

/** A working key, or null when logged out. Ten requests at once still ask for only one new key. */
export function getAccess(): Promise<string | null> {
  if (now && now.until > Date.now()) return Promise.resolve(now.access);
  if (out) return Promise.resolve(null);
  return (asking ??= (async () => {
    try {
      const refresh = web ? undefined : await SecureStore.getItemAsync(KEY);
      if (!web && !refresh) return null;
      return await keep(await ask<Keys>('refresh', { refresh }));
    } catch (e) {
      if (e instanceof LoginError && e.status === 401) { await forget(); return null; }
      throw e; // offline or a server problem is not a reason to log anyone out
    } finally { asking = null; }
  })());
}
const authed = async <T>(action: string, body?: object) => { const t = await getAccess(); if (!t) throw new LoginError('Log in again.', 401); return ask<T>(action, body, t); };

export const login = {
  signUp: (email: string, password: string, human: string) => ask('signup', { email, password, human }),
  signUpCode: async (email: string, code: string, device: string) => void (await keep(await ask<Keys>('signup-check', { email, code, device }))),
  withPassword: async (email: string, password: string, device: string) => void (await keep(await ask<Keys>('password', { email, password, device }))),
  sendCode: (email: string, human: string) => ask('code', { email, human }),
  withCode: async (email: string, code: string, device: string) => void (await keep(await ask<Keys>('code-check', { email, code, device }))),
  forgot: (email: string, human: string) => ask('forgot', { email, human }),
  forgotCode: (email: string, code: string) => ask<{ ticket: string }>('forgot-check', { email, code }),
  newPassword: async (ticket: string, password: string, device: string) => void (await keep(await ask<Keys>('forgot-finish', { ticket, password, device }))),
  devices: () => authed<{ here: string; devices: { id: string; device: string; created_at: string; last_used_at: string }[] }>('devices'),
  endDevice: (id: string) => authed('device-end', { id }),
  sendDeleteCode: () => authed('delete-code'),
  deleteAccount: async (proof: { password: string } | { code: string }) => { await authed('delete', proof); await forget(); },
  /** Works offline too: this phone forgets first, and the session ends on its own later. */
  logOut: async (everywhere = false) => { const t = now?.access; try { if (t) await ask(everywhere ? 'logout-all' : 'logout', {}, t); } catch (e) { if (everywhere) throw e; } await forget(); },
};
