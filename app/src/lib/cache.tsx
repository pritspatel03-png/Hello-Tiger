import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, QueryCache, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Image } from 'expo-image';
import * as Network from 'expo-network';
import { useEffect, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { login, onLogin } from './login';
import { trouble } from './trouble';

const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** How long each thing counts as fresh. Inside that time, opening a page asks the server nothing. The first word of a query key picks the line. */
export const FRESH = {
  config: 5 * MIN, events: 10 * MIN, quiz: 5 * MIN, song: DAY, gifs: HOUR, board: MIN,   // the same for everyone
  me: 5 * MIN, busy: 5 * MIN, person: 5 * MIN, week: MIN, matches: 30 * SEC, superlikes: MIN,
  chat: Infinity,        // live messages keep it up to date, see chat.ts
  devices: 0, wheel: 0,  // always ask
} as const;
/** Only these are written to the phone. Never matches, people, chats or calendars: anyone holding the phone could read them. */
const ON_PHONE = ['config', 'events', 'song', 'gifs'];

export const cache = new QueryClient({
  queryCache: new QueryCache({ onError: (e, q) => { if (onlineManager.isOnline()) trouble(`load ${q.queryKey[0]}`, e); } }), // after the last try
  defaultOptions: { queries: {
  staleTime: MIN, gcTime: 30 * MIN,
  // a "no" from the server stays a no. Bad internet gets three more tries, spread out so phones don't all retry together
  retry: (n, e) => { const s = (e as { status?: number; code?: string }); return n < 3 && !(s.status && s.status >= 400 && s.status < 500) && !/^(42|P0|PGRST3)/.test(s.code ?? ''); },
  retryDelay: (n) => Math.min(8000, 1000 * 2 ** n) * (0.5 + Math.random()),
} } });
for (const [k, staleTime] of Object.entries(FRESH)) cache.setQueryDefaults([k], { staleTime, ...(ON_PHONE.includes(k) && { gcTime: DAY }) });

const phone = createAsyncStoragePersister({ storage: AsyncStorage, key: 'hello-tiger-cache', throttleTime: 2000 });
if (Platform.OS !== 'web') onlineManager.setEventListener((set) => { const s = Network.addNetworkStateListener((n) => set(n.isInternetReachable !== false && n.isConnected !== false)); return () => s.remove(); });

/** Goes around everything in app/_layout.tsx. */
export function CacheProvider({ children, version }: { children: ReactNode; version: string }) {
  useEffect(() => {
    const back = AppState.addEventListener('change', (s) => { if (Platform.OS !== 'web') focusManager.setFocused(s === 'active'); });
    const out = onLogin((id) => { if (!id) void forgetEverything(); });
    return () => { back.remove(); out(); };
  }, []);
  return <PersistQueryClientProvider client={cache} persistOptions={{ persister: phone, maxAge: DAY, buster: version, dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && ON_PHONE.includes(String(q.queryKey[0])) } }}>{children}</PersistQueryClientProvider>;
}

/** After log out, nothing about this person is left on the phone or in memory. */
export async function forgetEverything() { await cache.cancelQueries(); cache.clear(); await Promise.all([phone.removeClient(), Image.clearMemoryCache(), Image.clearDiskCache()]); }
export async function logOut(everywhere = false) { await login.logOut(everywhere); await forgetEverything(); }

/** Start loading when a finger goes down, not when the page opens. <Pressable onPressIn={() => warm(['person', id], () => loadPerson(id))}> */
export const warm = <T,>(queryKey: readonly unknown[], queryFn: () => Promise<T>) => { void cache.prefetchQuery({ queryKey, queryFn }); };

/** At match time ask once, after a random 0 to 5 seconds, so thousands of phones don't knock in the same instant. */
export function atMatchTime(when: Date, run: () => void) {
  let t: ReturnType<typeof setTimeout>; const extra = Math.random() * 5000;
  const wait = () => { const left = when.getTime() + extra - Date.now(); t = left > 0 ? setTimeout(wait, Math.min(left, HOUR)) : (run(), t); }; // phones lose track of very long timers
  wait(); return () => clearTimeout(t);
}
