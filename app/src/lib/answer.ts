import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { cache } from './cache';
import type { Match } from './data';
import { usePageChange } from './PageChange';
import { ring } from './api';
import { supabase } from './supabase';

/** Saying yes or no to a match. A no is silent: the other person is never told. */
export function useAnswer(m?: Match) {
  const go = usePageChange(), router = useRouter(), [err, setErr] = useState('');
  const answer = async (yes: boolean) => {
    if (!m) return;
    const { data, error } = await supabase.rpc('respond', { mid: m.id, yes });
    if (error) return setErr('That didn’t go through. Try again.');
    void cache.invalidateQueries({ queryKey: ['matches'] });
    if (!data) return router.dismissTo('/matches');
    ring();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    go({ pathname: '/mutual', params: { id: m.id, name: m.name } }, 'heart', undefined, '#1f5c4d');
  };
  return { answer, err };
}
