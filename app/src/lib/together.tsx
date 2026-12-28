import { skipToken, useQuery } from '@tanstack/react-query';
import { useIsFocused, useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { cache } from './cache';
import type { GameId } from './games';
import { useMe } from './me';
import { notice } from './Notice';
import { supabase } from './supabase';

// Two phones in the same game. The database decides who is in which game (20261230000001_game_sync.sql).
// Answers never travel here, only "which card are we on": the database keeps an answer hidden until you gave yours.
export type Session = { id: string; match_id: string; game: GameId; opener: string; joined_at: string | null; ended_at: string | null; opener_left: boolean | null; first?: boolean };
const BEAT = 5000, BIG = 8000;

/** The newest thing we know about a match's game. Once it ended, a late answer can't bring it back. */
export function putGame(x: Session) { cache.setQueryData<Session | null>(['play', x.match_id], (old) => (old?.id === x.id && old.ended_at && !x.ended_at ? old : x)); }

type Line = { /** both are in, and the line is open */ live: boolean; first: boolean; opener: boolean; tell: (k: string, x: unknown) => void; hear: (k: string, f: (x: unknown) => void) => () => void };
const Ctx = createContext<Line>({ live: false, first: true, opener: true, tell: () => {}, hear: () => () => {} });
export const useLine = () => useContext(Ctx);

export function Together({ id, game, name, sid, children }: { id: string; game: GameId; name: string; sid?: string; children: ReactNode }) {
  const router = useRouter(), here = useIsFocused(), uid = useMe().uid!, s = useQuery<Session | null>({ queryKey: ['play', id], queryFn: skipToken }).data;
  const [mine, setMine] = useState(''), [first, setFirst] = useState(true), [live, setLive] = useState(false), ears = useRef(new Set<{ k: string; f: (x: unknown) => void }>()), line = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const now = s?.id === mine ? s : null, over = !!now?.ended_at && (!!now.joined_at || now.opener !== uid), playing = now?.joined_at && !now.ended_at ? now.id : '';

  useEffect(() => {
    let on = true, at = '';
    const start = async (join?: string) => {
      const { data, error } = await (join ? supabase.rpc('in_game', { sid: join }) : supabase.rpc('open_game', { mid: id, what: game }));
      if (error) return; // the game still works alone
      const x = data as Session;
      if (!on) return void supabase.rpc('leave_game', { sid: x.id }).then(() => {});
      at = x.id; putGame(x); setFirst(x.first !== false); setMine(x.id);
      if (x.game !== game) router.setParams({ game: x.game }); // they opened another one first
    };
    const beat = async () => {
      if (!at || AppState.currentState === 'background') return;
      const was = at, { data, error } = await supabase.rpc('in_game', { sid: was });
      if (!on || was !== at) return;
      const x = data as Session | null, old = cache.getQueryData<Session>(['play', id]);
      if (x?.ended_at && !x.joined_at && x.opener === uid) { at = ''; return start(); } // I was away and they opened one
      if (x) putGame(x); else if (error?.message === 'not available' && old?.id === was) putGame({ ...old, ended_at: new Date().toISOString(), opener_left: null });
    };
    void start(sid);
    const t = setInterval(() => void beat(), BEAT), back = AppState.addEventListener('change', (a) => { if (a === 'active') void beat(); });
    return () => { on = false; clearInterval(t); back.remove(); if (at) void supabase.rpc('leave_game', { sid: at }).then(() => {}); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- one visit is one game, whatever its name turns into

  useEffect(() => {
    if (!over || !here) return;
    notice({ text: now?.opener_left != null && now.opener_left === (now.opener !== uid) ? `${name || 'They'} left the game` : 'That game ended' });
    if (router.canGoBack()) router.back(); else router.replace({ pathname: '/chat/[id]', params: { id } });
  }, [over, here]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when it ends

  useEffect(() => {
    if (!playing) return;
    let on = true;
    void supabase.realtime.setAuth().then(() => {
      if (!on) return;
      const x = line.current = supabase.channel('play:' + playing, { config: { private: true } });
      // from their phone, so nothing in it is trusted: each game checks what it is given
      x.on('broadcast', { event: 'play' }, ({ payload }) => { if (typeof payload?.k === 'string' && JSON.stringify(payload).length < BIG) ears.current.forEach((e) => { if (e.k === payload.k) e.f(payload.x); }); }).subscribe((st) => { if (on) setLive(st === 'SUBSCRIBED'); });
    }).catch(() => { /* rounds still arrive through the database */ });
    return () => { on = false; setLive(false); if (line.current) void supabase.removeChannel(line.current); line.current = null; };
  }, [playing]);

  const tell = useCallback((k: string, x: unknown) => { void line.current?.send({ type: 'broadcast', event: 'play', payload: { k, x } }).catch(() => {}); }, []);
  const hear = useCallback((k: string, f: (x: unknown) => void) => { const e = { k, f }; ears.current.add(e); return () => { ears.current.delete(e); }; }, []);
  const opener = now?.opener === uid, value = useMemo(() => ({ live, first, opener, tell, hear }), [live, first, opener, tell, hear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Like useState, but the same on both phones while you are both in. `ok` checks what the other phone sent, and must not change. */
export function useShared<T>(start: T, ok: (x: unknown) => x is T): [T, (x: T) => void] {
  const { live, opener, tell, hear } = useLine(), [v, setV] = useState(start), now = useRef({ n: 0, v: start });
  useEffect(() => {
    if (!live) return;
    const say = () => tell('state', now.current), offs = [hear('hello', say), hear('state', (x) => {
      const y = x as { n?: unknown; v?: unknown } | null;
      // both tapped at once: the opener's tap counts
      if (typeof y?.n !== 'number' || !ok(y.v) || y.n < now.current.n || (y.n === now.current.n && opener)) return;
      now.current = { n: y.n, v: y.v }; setV(y.v);
    })];
    if (opener) say(); else tell('hello', 0);
    return () => offs.forEach((off) => off());
  }, [live, opener, tell, hear, ok]);
  const set = useCallback((x: T) => { now.current = { n: now.current.n + 1, v: x }; setV(x); if (live) tell('state', now.current); }, [live, tell]);
  return [v, set];
}
