import { onlineManager, useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import type { StateName } from '@/empty/states';
import { pickState } from '@/empty/pickState';
import { batch } from './batch';
import { cache } from './cache';
import { supabase } from './supabase';

type Reply<T> = { data: T | null; error: unknown };
/** Turns a Supabase answer into data, or throws, so an error never looks like "nothing here" */
export const got = async <T,>(q: PromiseLike<Reply<T>>): Promise<T> => { const { data, error } = await q; if (error) throw error; return data as T; };
export const useOnline = () => useSyncExternalStore((f) => onlineManager.subscribe(f), () => onlineManager.isOnline(), () => true);
export function useShow(q: { data: unknown; isPending: boolean; error: unknown }, empty: StateName, isEmpty?: boolean) { return pickState(q, { online: useOnline(), empty, isEmpty }); }

// ---------- matches ----------
export type Match = { id: string; other: string; reasons: string[]; expires_at: string; my_answer: boolean | null; mutual: boolean; /** when this one came out. The newest are on top */ released_at: string; /** they sent me a superlike */ superliked: boolean; name: string; faculty: string; year: string };
export async function loadMatches() {
  const [rows, released] = await Promise.all([got(supabase.rpc('my_matches')) as Promise<Match[]>, got(supabase.rpc('released')) as Promise<boolean>]);
  // 100 at a time: the ids go in the address, and an address can't be longer than about 8,000 letters
  const ids = rows.map((x) => x.other), people = (await Promise.all([ids.slice(0, 100), ids.slice(100, 200)].filter((x) => x.length).map((x) => got(supabase.from('profiles').select('id, first_name, faculty, year').in('id', x).limit(100))))).flat();
  const matches = rows.flatMap((x) => { const p = people.find((q) => q.id === x.other); return p ? [{ ...x, name: p.first_name as string, faculty: p.faculty as string, year: p.year as string }] : []; });
  return { released, matches, had: released && !matches.length && ((await got(supabase.rpc('had_match'))) as boolean) };
}
export function useMatches() {
  const q = useQuery({ queryKey: ['matches'], queryFn: loadMatches });
  return { q, matches: q.data?.matches ?? null, released: q.data?.released ?? false, none: (!q.data?.released ? 'notYet' : q.data.had ? 'noneLeft' : 'noMatch') as StateName, error: q.error, load: async () => { await cache.refetchQueries({ queryKey: ['matches'] }); } };
}
/** Three superlikes in any seven days, and 25 yeses (`likes`) a day. The database counts them. */
export const useSuperlikes = () => useQuery({ queryKey: ['superlikes'], queryFn: async () => (await got(supabase.rpc('my_superlikes')) as { remaining: number; next_at: string | null; likes: number }[])[0] ?? { remaining: 0, next_at: null, likes: 0 } }).data;
export const useMatch = (id?: string) => { const m = useMatches(); return { ...m, match: m.matches?.find((x) => x.id === id) }; };

// ---------- one person ----------
export type Prompt = { slot: number; question: string; answer: string; voice_path: string | null };
export type Photo = { slot: number; path: string; blur_path: string; /** checked and fine. Until then only I see it */ okayed_at: string | null };
type Person = { prompts: Prompt[]; photos: Photo[]; read: number; songs: string[] };
// the database allows three prompts, photos and songs each, so only the people need a limit
const people = batch<Person>(async (ids) => {
  const rows = await got(supabase.from('profiles').select('id, prompts(slot, question, answer, voice_path), photos(slot, path, blur_path, okayed_at), prompt_reads!owner(count), profile_songs(song)').in('id', ids)
    .order('slot', { referencedTable: 'prompts' }).order('slot', { referencedTable: 'photos' }).order('slot', { referencedTable: 'profile_songs' }).limit(200));
  return new Map(rows.map((x) => [x.id as string, { prompts: x.prompts, photos: x.photos, read: (x.prompt_reads[0]?.count as number) ?? 0, songs: x.profile_songs.map((s) => s.song as string) }]));
});
export const loadPerson = async (who: string): Promise<Person> => (await people(who)) ?? { prompts: [], photos: [], read: 0, songs: [] };
export const personKey = (who: string) => ['person', who] as const;
export const usePerson = (who?: string) => useQuery({ queryKey: personKey(who ?? ''), queryFn: () => loadPerson(who!), enabled: !!who });

// ---------- chats and alerts ----------
export type Chat = { match_id: string; kind: string; body: string; mine: boolean; at: string; unread: boolean };
export const loadChats = () => got(supabase.rpc('my_chat_list')) as Promise<Chat[]>;
export const useChats = () => useQuery({ queryKey: ['chats'], queryFn: loadChats });
/** The game waiting for my answer in each chat */
export const loadTurns = () => got(supabase.rpc('my_turns')) as Promise<{ match_id: string; game: string }[]>;
export type Alert = { id: number; kind: 'match' | 'mutual' | 'message' | 'plan' | 'heart' | 'game' | 'call' | 'events' | 'report'; match_id: string | null; created_at: string; seen_at: string | null };
export const useAlerts = () => useQuery({ queryKey: ['alerts'], queryFn: () => got(supabase.from('alerts').select('id, kind, match_id, created_at, seen_at').order('created_at', { ascending: false }).limit(50)) as Promise<Alert[]> });

// ---------- events, the same for everyone ----------
export type Event = { id: string; title: string; place: string; starts_at: string; link: string | null; about: string | null; spot: string | null; rules: string | null; posted_by: string | null; free: boolean };
export const loadEvents = () => got(supabase.from('events').select('id, title, place, starts_at, link, about, spot, rules, posted_by, free').gte('starts_at', new Date(Date.now() - 3 * 3600000).toISOString()).order('starts_at').limit(50)) as Promise<Event[]>;
export const useEvents = () => useQuery({ queryKey: ['events'], queryFn: loadEvents });
export const useSaved = () => useQuery({ queryKey: ['saved'], queryFn: async () => (await got(supabase.from('saved_events').select('event_id').limit(200))).map((x) => x.event_id as string) });

// ---------- how much of my profile is done ----------
export const useCounts = (uid: string | null) => useQuery({ queryKey: ['mine', uid], enabled: !!uid, queryFn: async () => {
  const { data: x, error } = await supabase.from('profiles').select('prompts(count), answers(count), profile_songs(count)').eq('id', uid!).maybeSingle();
  if (error) throw error;
  return { prompts: x?.prompts[0]?.count ?? 0, answers: x?.answers[0]?.count ?? 0, songs: x?.profile_songs[0]?.count ?? 0 };
} });

// ---------- dates you both said yes to ----------
export type Plan = { at: Date; idea: string; place: string };
/** The other phone wrote this, so nothing in it is trusted */
export function readPlan(body: string): Plan | null {
  try {
    const x = JSON.parse(body), at = new Date(x.at);
    return typeof x.idea === 'string' && typeof x.place === 'string' && !isNaN(+at) ? { at, idea: x.idea.slice(0, 80), place: x.place.slice(0, 80) } : null;
  } catch { return null; }
}
export const usePlans = () => useQuery({ queryKey: ['plans'], queryFn: async () => (await got(supabase.from('messages').select('id, match_id, body').eq('kind', 'plan').eq('hearted', true).order('id', { ascending: false }).limit(30)))
  .flatMap((m) => { const p = readPlan(m.body as string); return p && +p.at > Date.now() - 6 * 3600000 ? [{ ...p, id: m.id as number, match: m.match_id as string }] : []; }).sort((a, b) => +a.at - +b.at) });
