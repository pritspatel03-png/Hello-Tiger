import { supabase } from './supabase';

const told = new Set<string>();
/** Tells the admin page what broke on this phone: a place and a kind, never who or the error's words. Each thing once until the app restarts. */
export function trouble(place: string, e: unknown) {
  const x = e as { status?: number; code?: string; name?: string } | null, what = String(x?.code || x?.status || x?.name || 'failed');
  if (told.has(place + what)) return;
  told.add(place + what);
  void supabase.rpc('app_problem', { p_place: place, p_what: what }).then(({ error }) => { if (error) told.delete(place + what); }, () => told.delete(place + what)); // offline, or the database is what broke: say it next time
}
/** A crash. The phone closes the app right after, so give the message half a second to leave. */
type Handler = (e: unknown, fatal?: boolean) => void;
const g = (globalThis as { ErrorUtils?: { getGlobalHandler: () => Handler; setGlobalHandler: (f: Handler) => void } }).ErrorUtils;
if (g && !__DEV__) { const before = g.getGlobalHandler(); g.setGlobalHandler((e, fatal) => { trouble(fatal ? 'crash' : 'error', e); setTimeout(() => before(e, fatal), fatal ? 500 : 0); }); }
