import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { cache } from './cache';
import type { loadMatches, Match } from './data';
import { usePageChange } from './PageChange';
import { ring } from './api';
import { supabase } from './supabase';

/** Saying yes or no to a match. A no is silent: the other person is never told.
 *  `stay` keeps you on the page you are on. Gives back whether the answer was saved. */
export function useAnswer(m?: Match, stay = false) {
  const go = usePageChange(), router = useRouter(), [err, setErr] = useState('');
  const answer = async (yes: boolean, superlike = false) => {
    if (!m) return false;
    setErr('');
    const { data, error } = await (superlike ? supabase.rpc('superlike', { mid: m.id }) : supabase.rpc('respond', { mid: m.id, yes }));
    if (yes) void cache.invalidateQueries({ queryKey: ['superlikes'] });
    if (error) { setErr(error.message === 'no superlikes left' ? 'You’ve used your three superlikes this week.' : error.message === 'no likes left' ? 'That’s your 25 yeses for today. You get new ones at midnight.' : 'That didn’t go through. Try again.'); void cache.invalidateQueries({ queryKey: ['matches'] }); return false; }
    cache.setQueryData<Awaited<ReturnType<typeof loadMatches>>>(['matches'], (x) => x && { ...x, matches: x.matches.map((y) => (y.id === m.id ? { ...y, my_answer: yes } : y)) });
    void cache.invalidateQueries({ queryKey: ['matches'] });
    if (!data) { if (!stay) router.dismissTo('/matches'); return true; }
    ring();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    go({ pathname: '/mutual', params: { id: m.id, name: m.name } }, 'heart', undefined, '#1f5c4d');
    return true;
  };
  return { answer, err };
}
