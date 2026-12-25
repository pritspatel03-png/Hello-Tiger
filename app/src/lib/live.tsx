import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { cache } from './cache';
import { addMessage, catchUp, listen, type CallRow } from './chat';
import { useMe } from './me';

type Seen = { match_id: string; last_id: number };
const seenBy = (id: string) => ['seen', id] as const;
/** One live line for the whole app. New messages, hearts, "seen" and calls all come in here. */
export function useLive() {
  const { uid } = useMe(), router = useRouter(), shown = useRef('');
  useEffect(() => {
    if (!uid) return;
    const again = (...keys: string[]) => keys.forEach((k) => void cache.invalidateQueries({ queryKey: [k] }));
    return listen(uid, {
      message: (m) => { addMessage(m); again('chats', 'alerts'); if (m.kind === 'plan') again('plans'); if (!cache.getQueryData<{ matches: { id: string; mutual: boolean }[] }>(['matches'])?.matches.some((x) => x.id === m.match_id && x.mutual)) again('matches'); },
      seen: (s: Seen) => { cache.setQueryData(seenBy(s.match_id), s.last_id); },
      call: (c: CallRow) => {
        cache.setQueryData(['call', c.id], c);
        // someone is asking: show it once. A call is only ever asked, never just started
        if (c.state === 'asked' && c.asker !== uid && shown.current !== c.id) { shown.current = c.id; router.push({ pathname: '/call/[id]', params: { id: c.id } }); }
      },
    }, () => {
      again('chats', 'alerts', 'matches', 'plans');
      for (const q of cache.getQueryCache().findAll({ queryKey: ['chat'], type: 'active' })) void catchUp(String(q.queryKey[1])).catch(() => {});
    });
  }, [uid, router]);
}
