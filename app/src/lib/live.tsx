import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Keyboard } from 'react-native';
import { cache } from './cache';
import { addMessage, catchUp, listen, type CallRow } from './chat';
import { GAMES, pollNow } from './games';
import { useMe } from './me';
import { notice } from './Notice';
import { supabase } from './supabase';
import { putGame, type Session } from './together';

type Seen = { match_id: string; last_id: number };
// a call, safety or half-typed words are never pulled away: those pages get a line to tap instead
const BUSY = /^\/(call|call-ask|fakecall|safety|report|checkin|help|setup|delete|log-out|forgot|plan|add-event|feedback|edit-profile|crush|blocked|connect-calendar|account|privacy)(\/|$)/, AGAIN = 60000;
const seenBy = (id: string) => ['seen', id] as const;
/** One live line for the whole app. New messages, hearts, "seen" and calls all come in here. */
export function useLive() {
  const { uid } = useMe(), router = useRouter(), shown = useRef(''), path = usePathname(), at = useGlobalSearchParams<{ id?: string }>().id, here = useRef({ path, at }), left = useRef<Record<string, number>>({});
  useEffect(() => { here.current = { path, at }; }, [path, at]);
  useEffect(() => {
    if (!uid) return;
    const again = (...keys: string[]) => keys.forEach((k) => void cache.invalidateQueries({ queryKey: [k] }));
    const game = async (s: Session) => {
      putGame(s);
      if (s.ended_at) { if (s.joined_at) left.current[s.match_id] = Date.now(); if (shown.current === s.id) notice(null); return; }
      if (s.opener === uid || s.joined_at || shown.current === s.id) return;
      const inGame = here.current.path.startsWith('/play/');
      if (inGame && here.current.at === s.match_id) return; // Together.tsx has it
      shown.current = s.id;
      const find = () => cache.getQueryData<{ matches: { id: string; name: string }[] }>(['matches'])?.matches.find((x) => x.id === s.match_id)?.name;
      if (!find()) await cache.refetchQueries({ queryKey: ['matches'] }).catch(() => {});
      const name = find() ?? '', what = GAMES.find((g) => g.id === s.game)?.name; if (!what) return;
      const join = () => { Keyboard.dismiss(); router.push({ pathname: '/play/[game]', params: { game: s.game, id: s.match_id, name, sid: s.id } }); };
      // just out of a game with them: ask, so nobody is dragged back in
      if (inGame || BUSY.test(here.current.path) || Date.now() - (left.current[s.match_id] ?? 0) < AGAIN) notice({ text: `${name || 'Your match'} opened ${what}`, join }); else join();
    };
    return listen(uid, {
      message: (m) => { addMessage(m); again('chats', 'alerts'); if (m.kind === 'plan') again('plans'); if (!cache.getQueryData<{ matches: { id: string; mutual: boolean }[] }>(['matches'])?.matches.some((x) => x.id === m.match_id && x.mutual)) again('matches'); },
      seen: (s: Seen) => { cache.setQueryData(seenBy(s.match_id), s.last_id); },
      call: (c: CallRow) => {
        cache.setQueryData(['call', c.id], c);
        // someone is asking: show it once. A call is only ever asked, never just started
        if (c.state === 'asked' && c.asker !== uid && shown.current !== c.id) { shown.current = c.id; router.push({ pathname: '/call/[id]', params: { id: c.id } }); }
      },
      game: (s) => void game(s), turn: () => { pollNow(); again('turns'); },
    }, () => {
      void supabase.rpc('waiting_game').then(({ data }) => { if (data) void game(data as Session); }); again('chats', 'alerts', 'matches', 'plans');
      for (const q of cache.getQueryCache().findAll({ queryKey: ['chat'], type: 'active' })) void catchUp(String(q.queryKey[1])).catch(() => {});
    });
  }, [uid, router]);
}
