import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { cache } from './cache';
import { supabase } from './supabase';

export type Message = { id: number; match_id: string; sender: string; kind: 'text' | 'gif' | 'song' | 'voice' | 'drawing' | 'plan'; body: string; created_at: string };
const PAGE = 50, columns = 'id, match_id, sender, kind, body, created_at';

/** Newest first. For older ones pass the id of the oldest message on screen. Never use page numbers: they get slower the further back you go. */
export async function loadMessages(matchId: string, before?: number): Promise<Message[]> {
  let q = supabase.from('messages').select(columns).eq('match_id', matchId).order('id', { ascending: false }).limit(PAGE);
  if (before) q = q.lt('id', before);
  const { data, error } = await q;
  if (error) throw error;
  return data as Message[];
}

/** One live channel for the whole app, not one per chat. Call once after login, and call the returned function on log out.
 *  `caughtUp` runs each time the connection opens: load the open chat again there, because messages sent while offline are not replayed. */
export function listen(myId: string, onMessage: (m: Message) => void, caughtUp: () => void) {
  let channel: ReturnType<typeof supabase.channel> | null = null, waiting: ReturnType<typeof setTimeout> | undefined;
  const open = async () => {
    if (channel) return;
    const mine = (channel = supabase.channel('user:' + myId, { config: { private: true } }));
    await supabase.realtime.setAuth();
    if (channel !== mine) return; // closed while we waited
    mine.on('broadcast', { event: 'message' }, ({ payload }) => onMessage(payload as Message)).subscribe((s) => { if (s === 'SUBSCRIBED') caughtUp(); });
  };
  const close = () => { clearTimeout(waiting); if (channel) supabase.removeChannel(channel); channel = null; };
  // 0 to 2 seconds of random wait, so thousands of phones waking at 9:00 don't all connect in the same instant
  const start = () => { clearTimeout(waiting); waiting = setTimeout(open, Math.random() * 2000); };
  const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : s === 'background' ? close() : undefined));
  start();
  return () => { sub.remove(); close(); };
}

// ---------- the chat page ----------
type Pages = InfiniteData<Message[], number | undefined>;
/** Puts a message into the saved chat, once, whichever way it arrives. Give this to `listen`. */
export function addMessage(m: Message) {
  cache.setQueryData<Pages>(['chat', m.match_id], (old) => !old || old.pages.some((p) => p.some((x) => x.id === m.id)) ? old
    : { ...old, pages: [[m, ...old.pages[0]!].sort((a, b) => b.id - a.id), ...old.pages.slice(1)] });
}
/** After being offline: gets the newest 50 and joins them on. If more than 50 were missed, starts the chat fresh so there is no hole. */
export async function catchUp(matchId: string) {
  const old = cache.getQueryData<Pages>(['chat', matchId]); if (!old) return;
  const newest = await loadMessages(matchId), have = new Set(old.pages.flat().map((m) => m.id));
  if (have.size && newest.length === PAGE && !newest.some((m) => have.has(m.id))) return void cache.resetQueries({ queryKey: ['chat', matchId] });
  [...newest].reverse().forEach(addMessage);
}

export type Waiting = { key: string; kind: Message['kind']; body: string; failed: boolean };
/** Everything a chat page needs. `messages` runs oldest to newest. Show `waiting` under them, faded, and tap a failed one to send again. */
export function useChat(matchId: string, me: string) {
  const q = useInfiniteQuery({ queryKey: ['chat', matchId], queryFn: ({ pageParam }) => loadMessages(matchId, pageParam), initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.length === PAGE ? last[last.length - 1]!.id : undefined) });
  const [waiting, set] = useState<Waiting[]>([]);
  const send = useCallback(async (kind: Message['kind'], body: string, key = Date.now() + '-' + Math.random()) => {
    set((w) => [...w.filter((x) => x.key !== key), { key, kind, body, failed: false }]); // on screen straight away
    const { data, error } = await supabase.from('messages').insert({ match_id: matchId, sender: me, kind, body }).select(columns).single();
    if (error) { set((w) => w.map((x) => (x.key === key ? { ...x, failed: true } : x))); throw error; }
    addMessage(data as Message); set((w) => w.filter((x) => x.key !== key));
  }, [matchId, me]);
  const messages = useMemo(() => {
    const all = (q.data?.pages.flat() ?? []).reverse(), going = waiting.filter((w) => !w.failed).map((w) => w.body);
    if (!going.length) return all;
    // the live copy can beat the reply, so hide it until the waiting one is done
    return all.filter((m) => !(m.sender === me && going.includes(m.body) && Date.now() - Date.parse(m.created_at) < 15000));
  }, [q.data, waiting, me]);
  return { messages, waiting, send, isPending: q.isPending, error: q.error, data: q.data, older: () => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }, loadingOlder: q.isFetchingNextPage };
}
